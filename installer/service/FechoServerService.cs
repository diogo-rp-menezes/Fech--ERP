using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.ServiceProcess;
using System.Text;
using System.Threading;

namespace FechoERP.Service
{
    public class FechoServerService : ServiceBase
    {
        private Process _nodeProcess;
        private Thread _monitorThread;
        private volatile bool _stopping;
        private readonly object _procLock = new object();

        private string _installDir;
        private string _dataDir;
        private string _logDir;
        private string _envFile;

        public FechoServerService()
        {
            ServiceName = "FechoERPServer";
            CanStop = true;
            CanShutdown = true;
            AutoLog = true;
        }

        private void ResolvePaths()
        {
            string exeDir = AppDomain.CurrentDomain.BaseDirectory;
            // Service exe lives in <InstallDir>\service\FechoServerService.exe or <InstallDir>\server\
            string parent = Directory.GetParent(exeDir.TrimEnd('\\', '/')).FullName;
            if (Directory.Exists(Path.Combine(exeDir, "server")))
            {
                _installDir = exeDir.TrimEnd('\\', '/');
            }
            else
            {
                _installDir = parent;
            }

            _dataDir = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.CommonApplicationData),
                "FechoERP");
            _logDir = Path.Combine(_dataDir, "logs");
            _envFile = Path.Combine(_dataDir, "server.env");
            Directory.CreateDirectory(_logDir);
        }

        private void WriteLog(string level, string message)
        {
            try
            {
                string logFile = Path.Combine(_logDir, "server-" + DateTime.Now.ToString("yyyy-MM-dd") + ".log");
                string line = string.Format("[{0:yyyy-MM-dd HH:mm:ss}] [{1}] {2}{3}",
                    DateTime.Now, level, message, Environment.NewLine);
                File.AppendAllText(logFile, line, Encoding.UTF8);
            }
            catch
            {
                // Never crash service on log failure
            }
        }

        private Dictionary<string, string> LoadEnvFile(string path)
        {
            var dict = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
            if (!File.Exists(path)) return dict;

            foreach (string rawLine in File.ReadAllLines(path, Encoding.UTF8))
            {
                string line = rawLine.Trim();
                if (string.IsNullOrEmpty(line) || line.StartsWith("#")) continue;
                int eq = line.IndexOf('=');
                if (eq <= 0) continue;
                string key = line.Substring(0, eq).Trim();
                string val = line.Substring(eq + 1).Trim();
                if (val.Length >= 2 && ((val[0] == '"' && val[val.Length - 1] == '"') ||
                                        (val[0] == '\'' && val[val.Length - 1] == '\'')))
                {
                    val = val.Substring(1, val.Length - 2);
                }
                dict[key] = val;
            }
            return dict;
        }

        protected override void OnStart(string[] args)
        {
            ResolvePaths();
            _stopping = false;
            WriteLog("INFO", "Iniciando servico FechoERPServer. InstallDir=" + _installDir);

            _monitorThread = new Thread(MonitorLoop)
            {
                IsBackground = true,
                Name = "FechoNodeMonitor"
            };
            _monitorThread.Start();
        }

        private void MonitorLoop()
        {
            int restartDelayMs = 2000;
            const int maxDelayMs = 30000;

            while (!_stopping)
            {
                DateTime startedAt = DateTime.UtcNow;
                try
                {
                    string nodeExe = Path.Combine(_installDir, "runtime", "node.exe");
                    string serverDir = Path.Combine(_installDir, "server");
                    string mainJs = Path.Combine(serverDir, "build", "server", "main.js");

                    if (!File.Exists(nodeExe))
                    {
                        WriteLog("ERROR", "Node.js embutido nao encontrado em: " + nodeExe);
                        SleepInterruptible(10000);
                        continue;
                    }
                    if (!File.Exists(mainJs))
                    {
                        WriteLog("ERROR", "Servidor compilado nao encontrado em: " + mainJs);
                        SleepInterruptible(10000);
                        continue;
                    }

                    var envVars = LoadEnvFile(_envFile);
                    var psi = new ProcessStartInfo
                    {
                        FileName = nodeExe,
                        Arguments = "\"" + mainJs + "\"",
                        WorkingDirectory = serverDir,
                        UseShellExecute = false,
                        CreateNoWindow = true,
                        RedirectStandardOutput = true,
                        RedirectStandardError = true,
                        StandardOutputEncoding = Encoding.UTF8,
                        StandardErrorEncoding = Encoding.UTF8
                    };

                    foreach (var kv in envVars)
                    {
                        psi.EnvironmentVariables[kv.Key] = kv.Value;
                    }

                    var proc = new Process { StartInfo = psi, EnableRaisingEvents = true };
                    proc.OutputDataReceived += (s, e) =>
                    {
                        if (!string.IsNullOrEmpty(e.Data)) WriteLog("OUT", e.Data);
                    };
                    proc.ErrorDataReceived += (s, e) =>
                    {
                        if (!string.IsNullOrEmpty(e.Data)) WriteLog("ERR", e.Data);
                    };

                    lock (_procLock)
                    {
                        if (_stopping) break;
                        _nodeProcess = proc;
                        proc.Start();
                    }

                    WriteLog("INFO", "Processo Node.js iniciado (PID " + proc.Id + ").");
                    proc.BeginOutputReadLine();
                    proc.BeginErrorReadLine();
                    proc.WaitForExit();

                    int exitCode = proc.ExitCode;
                    lock (_procLock)
                    {
                        _nodeProcess = null;
                    }
                    proc.Dispose();

                    if (_stopping)
                    {
                        WriteLog("INFO", "Servidor encerrado normalmente pelo servico.");
                        break;
                    }

                    WriteLog("WARN", "Processo Node.js encerrou inesperadamente (codigo " + exitCode + ").");

                    // Reset backoff if it ran healthy for > 60s
                    if ((DateTime.UtcNow - startedAt).TotalSeconds > 60)
                    {
                        restartDelayMs = 2000;
                    }
                    else
                    {
                        restartDelayMs = Math.Min(restartDelayMs * 2, maxDelayMs);
                    }

                    WriteLog("INFO", "Reiniciando servidor em " + (restartDelayMs / 1000) + "s...");
                    SleepInterruptible(restartDelayMs);
                }
                catch (Exception ex)
                {
                    WriteLog("ERROR", "Falha ao executar processo Node.js: " + ex.Message);
                    SleepInterruptible(restartDelayMs);
                }
            }
        }

        private void SleepInterruptible(int totalMs)
        {
            int elapsed = 0;
            while (!_stopping && elapsed < totalMs)
            {
                Thread.Sleep(250);
                elapsed += 250;
            }
        }

        private void StopNodeProcess()
        {
            _stopping = true;
            Process proc;
            lock (_procLock)
            {
                proc = _nodeProcess;
            }

            if (proc != null)
            {
                try
                {
                    if (!proc.HasExited)
                    {
                        WriteLog("INFO", "Encerrando processo Node.js (PID " + proc.Id + ")...");
                        proc.Kill();
                        proc.WaitForExit(5000);
                    }
                }
                catch (Exception ex)
                {
                    WriteLog("WARN", "Erro ao encerrar Node.js: " + ex.Message);
                }
            }

            if (_monitorThread != null && _monitorThread.IsAlive)
            {
                _monitorThread.Join(6000);
            }
        }

        protected override void OnStop()
        {
            WriteLog("INFO", "Parando servico FechoERPServer...");
            StopNodeProcess();
        }

        protected override void OnShutdown()
        {
            WriteLog("INFO", "Desligamento do Windows detectado. Parando FechoERPServer...");
            StopNodeProcess();
        }

        public static void Main(string[] args)
        {
            if (Environment.UserInteractive && args.Length > 0 && args[0] == "--console")
            {
                var svc = new FechoServerService();
                svc.OnStart(args);
                Console.WriteLine("FechoERPServer rodando em modo console. Pressione ENTER para parar...");
                Console.ReadLine();
                svc.OnStop();
                return;
            }

            ServiceBase.Run(new FechoServerService());
        }
    }
}

