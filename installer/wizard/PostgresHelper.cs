using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.ServiceProcess;

namespace FechoERP.Installer
{
    public class DetectedPostgres
    {
        public bool Found { get; set; }
        public string ServiceName { get; set; }
        public string ServiceStatus { get; set; }
        public string InstallPath { get; set; }
        public string Summary
        {
            get
            {
                if (!Found) return "Nenhum PostgreSQL local detectado neste computador.";
                return string.Format("Detectado: {0} ({1}){2}",
                    string.IsNullOrEmpty(ServiceName) ? "Instalacao local" : ServiceName,
                    string.IsNullOrEmpty(ServiceStatus) ? "status desconhecido" : ServiceStatus,
                    string.IsNullOrEmpty(InstallPath) ? "" : " em " + InstallPath);
            }
        }
    }

    public static class PostgresHelper
    {
        public static DetectedPostgres DetectLocalPostgres()
        {
            var result = new DetectedPostgres { Found = false };

            try
            {
                foreach (ServiceController svc in ServiceController.GetServices())
                {
                    if (svc.ServiceName.StartsWith("postgresql", StringComparison.OrdinalIgnoreCase))
                    {
                        result.Found = true;
                        result.ServiceName = svc.ServiceName;
                        result.ServiceStatus = svc.Status.ToString();
                        break;
                    }
                }
            }
            catch
            {
                // Ignore service enumeration errors
            }

            string pgRoot = @"C:\Program Files\PostgreSQL";
            if (Directory.Exists(pgRoot))
            {
                string[] versions = Directory.GetDirectories(pgRoot);
                if (versions.Length > 0)
                {
                    Array.Sort(versions);
                    result.Found = true;
                    result.InstallPath = versions[versions.Length - 1];
                }
            }

            return result;
        }

        public static string DownloadPostgresInstaller(
            string url,
            string downloadDir,
            Action<string> log,
            Action<int> progressPercent)
        {
            ServicePointManager.SecurityProtocol =
                SecurityProtocolType.Tls12 | SecurityProtocolType.Tls11 | SecurityProtocolType.Tls;

            Directory.CreateDirectory(downloadDir);
            string fileName = Path.GetFileName(new Uri(url).LocalPath);
            if (string.IsNullOrEmpty(fileName) || !fileName.EndsWith(".exe", StringComparison.OrdinalIgnoreCase))
            {
                fileName = "postgresql-setup.exe";
            }
            string destPath = Path.Combine(downloadDir, fileName);

            if (File.Exists(destPath) && new FileInfo(destPath).Length > 50 * 1024 * 1024)
            {
                if (log != null) log("Instalador do PostgreSQL ja presente em cache: " + destPath);
                if (progressPercent != null) progressPercent(100);
                return destPath;
            }

            if (log != null) log("Baixando PostgreSQL de: " + url);

            var request = (HttpWebRequest)WebRequest.Create(url);
            request.UserAgent = "FechoERP-Installer/1.0";
            request.AllowAutoRedirect = true;
            request.Timeout = 30000;

            using (var response = (HttpWebResponse)request.GetResponse())
            using (var inStream = response.GetResponseStream())
            using (var outStream = new FileStream(destPath + ".partial", FileMode.Create, FileAccess.Write, FileShare.None))
            {
                long totalBytes = response.ContentLength;
                var buffer = new byte[81920];
                long received = 0;
                int lastPct = -1;
                int read;
                while ((read = inStream.Read(buffer, 0, buffer.Length)) > 0)
                {
                    outStream.Write(buffer, 0, read);
                    received += read;
                    if (totalBytes > 0)
                    {
                        int pct = (int)((received * 100L) / totalBytes);
                        if (pct != lastPct)
                        {
                            lastPct = pct;
                            if (progressPercent != null) progressPercent(pct);
                        }
                    }
                }
            }

            if (File.Exists(destPath)) File.Delete(destPath);
            File.Move(destPath + ".partial", destPath);
            if (log != null) log("Download do PostgreSQL concluido (" + (new FileInfo(destPath).Length / (1024 * 1024)) + " MB).");
            return destPath;
        }

        public static void RunSilentInstall(
            string installerExe,
            string installDir,
            string superPassword,
            int port,
            Action<string> log)
        {
            string dataDir = Path.Combine(installDir, "data");
            string args = string.Format(
                "--mode unattended --unattendedmodeui minimal --superpassword \"{0}\" --serverport {1} --prefix \"{2}\" --datadir \"{3}\" --disable-components stackbuilder",
                superPassword.Replace("\"", "\\\""),
                port,
                installDir,
                dataDir);

            if (log != null) log("Executando instalacao silenciosa do PostgreSQL (pode levar 2 a 4 minutos)...");

            var psi = new ProcessStartInfo
            {
                FileName = installerExe,
                Arguments = args,
                UseShellExecute = false,
                CreateNoWindow = true
            };

            using (var proc = Process.Start(psi))
            {
                proc.WaitForExit();
                if (proc.ExitCode != 0)
                {
                    throw new InvalidOperationException(
                        "O instalador do PostgreSQL retornou erro (codigo " + proc.ExitCode + "). " +
                        "Verifique se a porta " + port + " esta livre ou se ja existe uma instalacao conflitante.");
                }
            }

            if (log != null) log("PostgreSQL instalado e servico iniciado com sucesso.");
        }

        public static string RunNodeScript(
            string nodeExe,
            string workingDir,
            string scriptPath,
            string arguments,
            Dictionary<string, string> envVars)
        {
            var psi = new ProcessStartInfo
            {
                FileName = nodeExe,
                Arguments = "\"" + scriptPath + "\" " + (arguments ?? ""),
                WorkingDirectory = workingDir,
                UseShellExecute = false,
                CreateNoWindow = true,
                RedirectStandardOutput = true,
                RedirectStandardError = true,
                StandardOutputEncoding = System.Text.Encoding.UTF8,
                StandardErrorEncoding = System.Text.Encoding.UTF8
            };

            if (envVars != null)
            {
                foreach (var kv in envVars)
                {
                    psi.EnvironmentVariables[kv.Key] = kv.Value;
                }
            }

            using (var proc = Process.Start(psi))
            {
                string stdout = proc.StandardOutput.ReadToEnd();
                string stderr = proc.StandardError.ReadToEnd();
                proc.WaitForExit();
                if (proc.ExitCode != 0)
                {
                    string msg = string.IsNullOrWhiteSpace(stderr) ? stdout : stderr;
                    throw new InvalidOperationException("Erro ao executar " + Path.GetFileName(scriptPath) + ": " + msg.Trim());
                }
                return stdout.Trim();
            }
        }
    }
}

