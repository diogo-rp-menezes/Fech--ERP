using System;
using System.Collections.Generic;
using System.IO;
using System.Text;
using System.Threading;

namespace FechoERP.Installer
{
    public class InstallResult
    {
        public bool Success { get; set; }
        public string ErrorMessage { get; set; }
        public string ServerOrigin { get; set; }
        public string CaCertExportPath { get; set; }
        public string ClientExePath { get; set; }
        public string LogFilePath { get; set; }
    }

    public static class InstallerEngine
    {
        public static InstallResult Execute(
            InstallConfig cfg,
            Action<string> onLog,
            Action<int, string> onProgress)
        {
            var result = new InstallResult { ServerOrigin = cfg.ComputedServerOrigin };
            var logLines = new List<string>();

            Action<string> log = delegate(string msg)
            {
                string stamped = "[" + DateTime.Now.ToString("HH:mm:ss") + "] " + msg;
                logLines.Add(stamped);
                if (onLog != null) onLog(stamped);
            };

            Action<int, string> progress = delegate(int pct, string status)
            {
                if (onProgress != null) onProgress(Math.Max(0, Math.Min(100, pct)), status);
            };

            try
            {
                Directory.CreateDirectory(cfg.InstallDir);
                Directory.CreateDirectory(cfg.DataDir);
                string logsDir = Path.Combine(cfg.DataDir, "logs");
                Directory.CreateDirectory(logsDir);
                result.LogFilePath = Path.Combine(logsDir, "install-" + DateTime.Now.ToString("yyyyMMdd-HHmmss") + ".log");

                log("Iniciando instalacao do Fecho ERP (modo: " + cfg.Mode + ").");
                log("Pasta de instalacao: " + cfg.InstallDir);

                // Stop existing service before overwriting server files
                if (cfg.IncludesServer)
                {
                    progress(5, "Verificando servico anterior...");
                    WindowsIntegration.StopAndDeleteServiceIfExists(log);
                }

                // 1. Extract Uninstaller
                progress(8, "Instalando desinstalador...");
                PayloadExtractor.ExtractPrefix(cfg.ExternalPayloadPath, "uninstaller", cfg.InstallDir, log, null);

                // 2. Server installation
                if (cfg.IncludesServer)
                {
                    string runtimeDir = Path.Combine(cfg.InstallDir, "runtime");
                    string serverDir = Path.Combine(cfg.InstallDir, "server");
                    string serviceDir = Path.Combine(cfg.InstallDir, "service");
                    string toolsDir = Path.Combine(cfg.InstallDir, "tools");

                    progress(12, "Extraindo runtime Node.js embutido...");
                    PayloadExtractor.ExtractPrefix(cfg.ExternalPayloadPath, "runtime", runtimeDir, log, null);

                    progress(18, "Extraindo servidor Fecho ERP...");
                    PayloadExtractor.ExtractPrefix(cfg.ExternalPayloadPath, "server", serverDir, log, delegate(int p)
                    {
                        progress(18 + (p * 17) / 100, "Extraindo servidor Fecho ERP (" + p + "%)...");
                    });

                    progress(35, "Extraindo servico Windows e utilitarios...");
                    PayloadExtractor.ExtractPrefix(cfg.ExternalPayloadPath, "service", serviceDir, log, null);
                    PayloadExtractor.ExtractPrefix(cfg.ExternalPayloadPath, "tools", toolsDir, log, null);

                    string nodeExe = Path.Combine(runtimeDir, "node.exe");
                    string pgSetupScript = Path.Combine(toolsDir, "pg-setup.mjs");
                    string certGenScript = Path.Combine(toolsDir, "cert-gen.mjs");
                    string adminJs = Path.Combine(serverDir, "build", "scripts", "admin.js");

                    // 2a. PostgreSQL Download & Install (if requested)
                    if (cfg.PgMode == PostgresMode.DownloadAndInstall)
                    {
                        string dlDir = Path.Combine(cfg.DataDir, "downloads");
                        progress(38, "Baixando instalador oficial do PostgreSQL...");
                        string pgInstaller = PostgresHelper.DownloadPostgresInstaller(
                            cfg.PgDownloadUrl,
                            dlDir,
                            log,
                            delegate(int p)
                            {
                                progress(38 + (p * 14) / 100, "Baixando PostgreSQL (" + p + "%)...");
                            });

                        progress(53, "Instalando PostgreSQL silenciosamente...");
                        PostgresHelper.RunSilentInstall(pgInstaller, cfg.PgInstallDir, cfg.PgAdminPassword, cfg.PgPort, log);

                        // Give PostgreSQL service a moment to accept connections
                        Thread.Sleep(3000);
                    }

                    // 2b. Verify PG connection & create database
                    progress(60, "Configurando banco de dados PostgreSQL...");
                    var pgEnv = new Dictionary<string, string>
                    {
                        { "PGPASSWORD", cfg.PgAdminPassword }
                    };

                    string ensureOut = PostgresHelper.RunNodeScript(
                        nodeExe,
                        serverDir,
                        pgSetupScript,
                        string.Format("--action ensure-db --host \"{0}\" --port {1} --user \"{2}\" --database \"{3}\"",
                            cfg.PgHost, cfg.PgPort, cfg.PgAdminUser, cfg.PgDatabase),
                        pgEnv);
                    log("Banco verificado: " + ensureOut);

                    string encodedAdminPwd = Uri.EscapeDataString(cfg.PgAdminPassword);
                    string adminDbUrl = string.Format("postgres://{0}:{1}@{2}:{3}/{4}",
                        Uri.EscapeDataString(cfg.PgAdminUser), encodedAdminPwd, cfg.PgHost, cfg.PgPort, Uri.EscapeDataString(cfg.PgDatabase));

                    // 2c. Run migrations
                    progress(65, "Executando migracoes do banco de dados...");
                    var migrateEnv = new Dictionary<string, string>
                    {
                        { "DATABASE_URL", adminDbUrl },
                        { "NODE_ENV", "development" }
                    };
                    string migrateOut = PostgresHelper.RunNodeScript(nodeExe, serverDir, adminJs, "migrate", migrateEnv);
                    log("Migracoes aplicadas com sucesso. " + migrateOut);

                    // 2d. Provision or rotate fecho_app runtime role
                    progress(69, "Configurando papel de execucao fecho_app...");
                    string runtimePassword = WindowsIntegration.GenerateStrongPassword(32);
                    bool roleAlreadyExists = ensureOut.IndexOf("\"runtimeRoleExists\":true", StringComparison.OrdinalIgnoreCase) >= 0;

                    if (!roleAlreadyExists)
                    {
                        var roleEnv = new Dictionary<string, string>
                        {
                            { "DATABASE_URL", adminDbUrl },
                            { "NODE_ENV", "development" },
                            { "FECHO_RUNTIME_PASSWORD", runtimePassword }
                        };
                        string roleOut = PostgresHelper.RunNodeScript(nodeExe, serverDir, adminJs, "runtime-role", roleEnv);
                        log(roleOut);
                    }
                    else
                    {
                        var rotEnv = new Dictionary<string, string>
                        {
                            { "PGPASSWORD", cfg.PgAdminPassword },
                            { "FECHO_RUNTIME_PASSWORD", runtimePassword }
                        };
                        PostgresHelper.RunNodeScript(
                            nodeExe,
                            serverDir,
                            pgSetupScript,
                            string.Format("--action rotate-runtime-password --host \"{0}\" --port {1} --user \"{2}\" --database \"{3}\"",
                                cfg.PgHost, cfg.PgPort, cfg.PgAdminUser, cfg.PgDatabase),
                            rotEnv);
                        log("Papel fecho_app existente atualizado com nova senha de execucao.");
                    }

                    // 2e. Create initial manager user
                    if (cfg.CreateInitialManager)
                    {
                        progress(72, "Criando usuario Gerente inicial...");
                        var userEnv = new Dictionary<string, string>
                        {
                            { "DATABASE_URL", adminDbUrl },
                            { "NODE_ENV", "development" },
                            { "FECHO_USER", cfg.ManagerUsername.Trim() },
                            { "FECHO_NAME", cfg.ManagerName.Trim() },
                            { "FECHO_PASSWORD", cfg.ManagerPassword },
                            { "FECHO_PIN", cfg.ManagerPin.Trim() },
                            { "FECHO_ROLE", "Gerente" }
                        };
                        try
                        {
                            string userOut = PostgresHelper.RunNodeScript(nodeExe, serverDir, adminJs, "user", userEnv);
                            log(userOut);
                        }
                        catch (Exception ex)
                        {
                            if (ex.Message.IndexOf("duplicate key", StringComparison.OrdinalIgnoreCase) >= 0 ||
                                ex.Message.IndexOf("users_username_key", StringComparison.OrdinalIgnoreCase) >= 0)
                            {
                                log("Aviso: usuario '" + cfg.ManagerUsername + "' ja existe no banco. Mantendo cadastro existente.");
                            }
                            else
                            {
                                throw;
                            }
                        }
                    }

                    // 2f. TLS Certificates
                    progress(76, "Configurando certificados HTTPS...");
                    string tlsDir = Path.Combine(cfg.DataDir, "tls");
                    Directory.CreateDirectory(tlsDir);
                    string certDest = Path.Combine(tlsDir, "server.pem");
                    string keyDest = Path.Combine(tlsDir, "server.key");

                    if (cfg.CertificateMode == TlsMode.AutoGenerate)
                    {
                        List<string> lanIps = WindowsIntegration.GetLocalLanIps();
                        string extraHosts = Environment.MachineName.ToLowerInvariant();
                        string extraIps = string.Join(",", lanIps.ToArray());

                        string certArgs = string.Format(
                            "--out-dir \"{0}\" --host \"{1}\" --extra-hosts \"{2}\" --extra-ips \"{3}\"",
                            tlsDir,
                            cfg.ServerHostName.Trim(),
                            extraHosts,
                            extraIps);

                        string certOut = PostgresHelper.RunNodeScript(nodeExe, serverDir, certGenScript, certArgs, null);
                        log("Certificado HTTPS gerado: " + certOut);

                        string caCer = Path.Combine(tlsDir, "fecho-ca.cer");
                        WindowsIntegration.InstallRootCertificate(caCer, log);
                        result.CaCertExportPath = caCer;

                        if (cfg.ExportCaToDesktop)
                        {
                            string desktopCa = Path.Combine(
                                Environment.GetFolderPath(Environment.SpecialFolder.CommonDesktopDirectory),
                                "Fecho-ERP-Certificado-CA.cer");
                            File.Copy(caCer, desktopCa, true);
                            result.CaCertExportPath = desktopCa;
                            log("Certificado CA exportado para a Area de Trabalho: " + desktopCa);
                        }
                    }
                    else
                    {
                        PostgresHelper.RunNodeScript(
                            nodeExe,
                            serverDir,
                            certGenScript,
                            string.Format("--validate --cert \"{0}\" --key \"{1}\"", cfg.CustomCertPath, cfg.CustomKeyPath),
                            null);
                        File.Copy(cfg.CustomCertPath, certDest, true);
                        File.Copy(cfg.CustomKeyPath, keyDest, true);
                        log("Certificado e chave PEM proprios validados e copiados para " + tlsDir);
                    }

                    // 2g. Write server.env
                    progress(80, "Gravando configuracao do servidor (server.env)...");
                    string runtimeDbUrl = string.Format("postgres://fecho_app:{0}@{1}:{2}/{3}",
                        Uri.EscapeDataString(runtimePassword), cfg.PgHost, cfg.PgPort, Uri.EscapeDataString(cfg.PgDatabase));

                    var envBuilder = new StringBuilder();
                    envBuilder.AppendLine("# Configuracao gerada pelo Instalador do Fecho ERP");
                    envBuilder.AppendLine("NODE_ENV=production");
                    envBuilder.AppendLine("FECHO_ENVIRONMENT=operation");
                    envBuilder.AppendLine("HOST=" + cfg.BindIp);
                    envBuilder.AppendLine("PORT=" + cfg.ServerPort);
                    envBuilder.AppendLine("APP_ORIGIN=" + cfg.ComputedServerOrigin);
                    envBuilder.AppendLine("DATABASE_URL=" + runtimeDbUrl);
                    envBuilder.AppendLine("TLS_CERT_FILE=" + certDest);
                    envBuilder.AppendLine("TLS_KEY_FILE=" + keyDest);

                    string envPath = Path.Combine(cfg.DataDir, "server.env");
                    File.WriteAllText(envPath, envBuilder.ToString(), new UTF8Encoding(false));
                    log("Arquivo server.env gravado em " + envPath);

                    // 2h. Windows Service & Firewall
                    progress(83, "Registrando e iniciando Servico do Windows...");
                    string serviceExe = Path.Combine(serviceDir, "FechoServerService.exe");
                    WindowsIntegration.InstallAndStartService(serviceExe, log);

                    if (cfg.ConfigureFirewall)
                    {
                        WindowsIntegration.ConfigureFirewallRule(cfg.ServerPort, log);
                    }

                    // Verify /health comes up
                    progress(86, "Verificando saude do servidor HTTPS...");
                    bool healthy = false;
                    string healthMsg = "";
                    for (int attempt = 1; attempt <= 12; attempt++)
                    {
                        if (WindowsIntegration.TestHealthEndpoint(cfg.ComputedServerOrigin, out healthMsg))
                        {
                            healthy = true;
                            break;
                        }
                        Thread.Sleep(1500);
                    }
                    if (healthy)
                    {
                        log("Saude do servidor confirmada: " + healthMsg);
                    }
                    else
                    {
                        log("Aviso: o servico foi iniciado, mas /health ainda nao respondeu (" + healthMsg + "). Verifique os logs em " + logsDir);
                    }
                }

                // 3. Client installation
                if (cfg.IncludesClient)
                {
                    // Import CA certificate if provided in Client-only mode
                    if (cfg.Mode == InstallMode.ClientOnly && !string.IsNullOrWhiteSpace(cfg.ClientCaCertPath) && File.Exists(cfg.ClientCaCertPath))
                    {
                        progress(30, "Importando certificado CA do servidor...");
                        WindowsIntegration.InstallRootCertificate(cfg.ClientCaCertPath, log);
                    }

                    string clientDir = Path.Combine(cfg.InstallDir, "client");
                    int basePct = cfg.IncludesServer ? 88 : 20;
                    int spanPct = cfg.IncludesServer ? 8 : 65;

                    progress(basePct, "Extraindo aplicativo cliente Fecho ERP...");
                    PayloadExtractor.ExtractPrefix(cfg.ExternalPayloadPath, "client", clientDir, log, delegate(int p)
                    {
                        progress(basePct + (p * spanPct) / 100, "Extraindo aplicativo cliente (" + p + "%)...");
                    });

                    string clientExe = Path.Combine(clientDir, "Fecho ERP.exe");
                    result.ClientExePath = clientExe;

                    if (!string.IsNullOrWhiteSpace(cfg.ComputedServerOrigin) && cfg.ComputedServerOrigin.StartsWith("https://", StringComparison.OrdinalIgnoreCase))
                    {
                        WindowsIntegration.WriteClientConnection(cfg.ComputedServerOrigin, log);
                    }

                    if (cfg.CreateDesktopShortcut && File.Exists(clientExe))
                    {
                        string desktopLnk = Path.Combine(
                            Environment.GetFolderPath(Environment.SpecialFolder.CommonDesktopDirectory),
                            "Fech\u00f4 ERP.lnk");
                        WindowsIntegration.CreateShortcut(desktopLnk, clientExe, clientDir, "Fecho ERP - Sistema de Gestao");
                        log("Atalho criado na Area de Trabalho.");
                    }

                    if (cfg.CreateStartMenuShortcut && File.Exists(clientExe))
                    {
                        string startDir = Path.Combine(
                            Environment.GetFolderPath(Environment.SpecialFolder.CommonPrograms),
                            "Fech\u00f4 ERP");
                        WindowsIntegration.CreateShortcut(
                            Path.Combine(startDir, "Fech\u00f4 ERP.lnk"),
                            clientExe,
                            clientDir,
                            "Fecho ERP - Sistema de Gestao");
                        log("Atalho criado no Menu Iniciar.");
                    }
                }

                // 4. Register Uninstaller
                progress(98, "Registrando programa no Windows...");
                string uninstallExe = Path.Combine(cfg.InstallDir, "FechoERP-Uninstall.exe");
                WindowsIntegration.RegisterUninstaller(cfg.InstallDir, uninstallExe, "0.1.0", cfg.Mode);

                if (cfg.CreateStartMenuShortcut && File.Exists(uninstallExe))
                {
                    string startDir = Path.Combine(
                        Environment.GetFolderPath(Environment.SpecialFolder.CommonPrograms),
                        "Fech\u00f4 ERP");
                    WindowsIntegration.CreateShortcut(
                        Path.Combine(startDir, "Desinstalar Fech\u00f4 ERP.lnk"),
                        uninstallExe,
                        cfg.InstallDir,
                        "Desinstalar Fecho ERP");
                }

                progress(100, "Instalacao concluida com sucesso!");
                log("Instalacao finalizada sem erros.");
                result.Success = true;
            }
            catch (Exception ex)
            {
                log("ERRO: " + ex.Message);
                result.Success = false;
                result.ErrorMessage = ex.Message;
            }
            finally
            {
                try
                {
                    if (!string.IsNullOrEmpty(result.LogFilePath))
                    {
                        File.WriteAllLines(result.LogFilePath, logLines.ToArray(), Encoding.UTF8);
                    }
                }
                catch
                {
                    // Ignore log write failure
                }
            }

            return result;
        }
    }
}

