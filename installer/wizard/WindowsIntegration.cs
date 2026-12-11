using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Net.NetworkInformation;
using System.Net.Sockets;
using System.Reflection;
using System.Security.Cryptography;
using System.Security.Cryptography.X509Certificates;
using System.ServiceProcess;
using System.Text;
using System.Threading;
using Microsoft.Win32;

namespace FechoERP.Installer
{
    public static class WindowsIntegration
    {
        public const string ServiceName = "FechoERPServer";
        public const string FirewallRuleName = "Fecho ERP Servidor HTTPS";
        public const string UninstallRegKey = @"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\FechoERP";

        public static List<string> GetLocalLanIps()
        {
            var ips = new List<string>();
            try
            {
                foreach (NetworkInterface ni in NetworkInterface.GetAllNetworkInterfaces())
                {
                    if (ni.OperationalStatus != OperationalStatus.Up) continue;
                    if (ni.NetworkInterfaceType == NetworkInterfaceType.Loopback) continue;
                    IPInterfaceProperties props = ni.GetIPProperties();
                    foreach (UnicastIPAddressInformation addr in props.UnicastAddresses)
                    {
                        if (addr.Address.AddressFamily == AddressFamily.InterNetwork)
                        {
                            string ip = addr.Address.ToString();
                            if (!ip.StartsWith("169.254.") && !ips.Contains(ip))
                            {
                                ips.Add(ip);
                            }
                        }
                    }
                }
            }
            catch
            {
                // Best effort
            }
            return ips;
        }

        public static string GenerateStrongPassword(int length)
        {
            const string chars = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
            var data = new byte[length];
            using (var rng = new RNGCryptoServiceProvider())
            {
                rng.GetBytes(data);
            }
            var sb = new StringBuilder(length);
            for (int i = 0; i < length; i++)
            {
                sb.Append(chars[data[i] % chars.Length]);
            }
            return sb.ToString();
        }

        public static void InstallRootCertificate(string certPath, Action<string> log)
        {
            if (!File.Exists(certPath))
            {
                throw new FileNotFoundException("Arquivo de certificado CA nao encontrado: " + certPath);
            }

            var cert = new X509Certificate2(certPath);
            var store = new X509Store(StoreName.Root, StoreLocation.LocalMachine);
            store.Open(OpenFlags.ReadWrite);
            try
            {
                var existing = store.Certificates.Find(X509FindType.FindByThumbprint, cert.Thumbprint, false);
                if (existing.Count == 0)
                {
                    store.Add(cert);
                    if (log != null) log("Certificado CA instalado na Autoridade de Certificacao Raiz Confiavel do Windows.");
                }
                else
                {
                    if (log != null) log("Certificado CA ja estava instalado na raiz confiavel do Windows.");
                }
            }
            finally
            {
                store.Close();
            }
        }

        public static void StopAndDeleteServiceIfExists(Action<string> log)
        {
            try
            {
                ServiceController found = null;
                foreach (var svc in ServiceController.GetServices())
                {
                    if (string.Equals(svc.ServiceName, ServiceName, StringComparison.OrdinalIgnoreCase))
                    {
                        found = svc;
                        break;
                    }
                }

                if (found != null)
                {
                    if (found.Status != ServiceControllerStatus.Stopped && found.Status != ServiceControllerStatus.StopPending)
                    {
                        if (log != null) log("Parando servico existente " + ServiceName + "...");
                        found.Stop();
                        found.WaitForStatus(ServiceControllerStatus.Stopped, TimeSpan.FromSeconds(20));
                    }
                    found.Dispose();
                    RunCmd("sc.exe", "delete " + ServiceName, true);
                    Thread.Sleep(1500);
                }
            }
            catch (Exception ex)
            {
                if (log != null) log("Aviso ao limpar servico anterior: " + ex.Message);
            }
        }

        public static void InstallAndStartService(string serviceExePath, Action<string> log)
        {
            StopAndDeleteServiceIfExists(log);

            string createArgs = string.Format(
                "create {0} binPath= \"\\\"{1}\\\"\" start= auto DisplayName= \"Fecho ERP Servidor\"",
                ServiceName,
                serviceExePath);

            RunCmd("sc.exe", createArgs, false);
            RunCmd("sc.exe", "description " + ServiceName + " \"Servidor local do Fecho ERP (Fastify + PostgreSQL)\"", true);
            RunCmd("sc.exe", "failure " + ServiceName + " reset= 86400 actions= restart/5000/restart/15000/restart/30000", true);

            if (log != null) log("Iniciando servico " + ServiceName + "...");
            RunCmd("sc.exe", "start " + ServiceName, false);

            // Wait for running status
            using (var svc = new ServiceController(ServiceName))
            {
                svc.WaitForStatus(ServiceControllerStatus.Running, TimeSpan.FromSeconds(20));
            }
            if (log != null) log("Servico " + ServiceName + " iniciado e configurado para inicializacao automatica.");
        }

        public static void ConfigureFirewallRule(int port, Action<string> log)
        {
            RunCmd("netsh.exe", "advfirewall firewall delete rule name=\"" + FirewallRuleName + "\"", true);
            string addArgs = string.Format(
                "advfirewall firewall add rule name=\"{0}\" dir=in action=allow protocol=TCP localport={1} profile=private,domain",
                FirewallRuleName,
                port);
            RunCmd("netsh.exe", addArgs, false);
            if (log != null) log("Regra de Firewall do Windows configurada para a porta TCP " + port + ".");
        }

        public static void WriteClientConnection(string origin, Action<string> log)
        {
            string appData = Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData);
            string fechoDir = Path.Combine(appData, "Fech\u00f4 ERP");
            Directory.CreateDirectory(fechoDir);

            string connFile = Path.Combine(fechoDir, "connection.json");
            string escapedOrigin = origin.Replace("\\", "\\\\").Replace("\"", "\\\"");
            string json = "{\"version\":1,\"origin\":\"" + escapedOrigin + "\"}";
            File.WriteAllText(connFile, json, new UTF8Encoding(false));
            if (log != null) log("Conexao do cliente pre-configurada para: " + origin);
        }

        public static void CreateShortcut(string shortcutPath, string targetPath, string workingDir, string description)
        {
            string dir = Path.GetDirectoryName(shortcutPath);
            if (!string.IsNullOrEmpty(dir)) Directory.CreateDirectory(dir);

            Type shellType = Type.GetTypeFromProgID("WScript.Shell");
            if (shellType == null) return;
            object shell = Activator.CreateInstance(shellType);
            try
            {
                object shortcut = shellType.InvokeMember("CreateShortcut", BindingFlags.InvokeMethod, null, shell, new object[] { shortcutPath });
                Type scType = shortcut.GetType();
                scType.InvokeMember("TargetPath", BindingFlags.SetProperty, null, shortcut, new object[] { targetPath });
                scType.InvokeMember("WorkingDirectory", BindingFlags.SetProperty, null, shortcut, new object[] { workingDir });
                scType.InvokeMember("Description", BindingFlags.SetProperty, null, shortcut, new object[] { description });
                scType.InvokeMember("Save", BindingFlags.InvokeMethod, null, shortcut, null);
            }
            finally
            {
                if (shell != null) System.Runtime.InteropServices.Marshal.ReleaseComObject(shell);
            }
        }

        public static void RegisterUninstaller(string installDir, string uninstallerExe, string version, InstallMode mode)
        {
            using (RegistryKey key = Registry.LocalMachine.CreateSubKey(UninstallRegKey))
            {
                if (key == null) return;
                key.SetValue("DisplayName", "Fech\u00f4 ERP");
                key.SetValue("DisplayVersion", version);
                key.SetValue("Publisher", "Fech\u00f4 ERP");
                key.SetValue("InstallLocation", installDir);
                key.SetValue("UninstallString", "\"" + uninstallerExe + "\"");
                key.SetValue("NoModify", 1, RegistryValueKind.DWord);
                key.SetValue("NoRepair", 1, RegistryValueKind.DWord);
                key.SetValue("FechoInstallMode", mode.ToString());
            }
        }

        public static bool TestHealthEndpoint(string origin, out string message)
        {
            ServicePointManager.SecurityProtocol =
                SecurityProtocolType.Tls12 | SecurityProtocolType.Tls11 | SecurityProtocolType.Tls;

            string url = origin.TrimEnd('/') + "/health";
            try
            {
                var req = (HttpWebRequest)WebRequest.Create(url);
                req.Method = "GET";
                req.Timeout = 7000;
                req.AllowAutoRedirect = false;

                using (var resp = (HttpWebResponse)req.GetResponse())
                using (var reader = new StreamReader(resp.GetResponseStream(), Encoding.UTF8))
                {
                    string body = reader.ReadToEnd();
                    if (resp.StatusCode == HttpStatusCode.OK &&
                        body.IndexOf("\"status\":\"ok\"", StringComparison.OrdinalIgnoreCase) >= 0 &&
                        body.IndexOf("\"mode\":\"local-authority\"", StringComparison.OrdinalIgnoreCase) >= 0)
                    {
                        message = "Conexao verificada com sucesso! Servidor Fecho ERP respondendo em " + origin;
                        return true;
                    }
                    message = "O endereco respondeu, mas nao parece ser um servidor Fecho ERP valido.";
                    return false;
                }
            }
            catch (WebException ex)
            {
                if (ex.Status == WebExceptionStatus.TrustFailure)
                {
                    message = "Falha de confianca no certificado HTTPS. Importe o arquivo fecho-ca.cer do servidor antes de conectar.";
                }
                else
                {
                    message = "Nao foi possivel conectar em " + url + ": " + ex.Message;
                }
                return false;
            }
            catch (Exception ex)
            {
                message = "Erro ao testar conexao: " + ex.Message;
                return false;
            }
        }

        public static string RunCmd(string fileName, string arguments, bool ignoreError)
        {
            var psi = new ProcessStartInfo
            {
                FileName = fileName,
                Arguments = arguments,
                UseShellExecute = false,
                CreateNoWindow = true,
                RedirectStandardOutput = true,
                RedirectStandardError = true
            };
            using (var proc = Process.Start(psi))
            {
                string stdout = proc.StandardOutput.ReadToEnd();
                string stderr = proc.StandardError.ReadToEnd();
                proc.WaitForExit();
                if (!ignoreError && proc.ExitCode != 0)
                {
                    throw new InvalidOperationException(
                        string.Format("Comando '{0} {1}' falhou (codigo {2}): {3}",
                            fileName, arguments, proc.ExitCode, string.IsNullOrWhiteSpace(stderr) ? stdout : stderr));
                }
                return stdout;
            }
        }
    }
}

