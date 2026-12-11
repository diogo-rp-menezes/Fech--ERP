using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.ServiceProcess;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Win32;

namespace FechoERP.Uninstaller
{
    public class UninstallerForm : Form
    {
        private const string ServiceName = "FechoERPServer";
        private const string FirewallRuleName = "Fecho ERP Servidor HTTPS";
        private const string UninstallRegKey = @"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\FechoERP";

        private readonly CheckBox _chkRemoveData;
        private readonly Button _btnUninstall;
        private readonly Label _lblStatus;

        public UninstallerForm()
        {
            Text = "Desinstalar Fech\u00f4 ERP";
            Size = new Size(480, 260);
            StartPosition = FormStartPosition.CenterScreen;
            FormBorderStyle = FormBorderStyle.FixedDialog;
            MaximizeBox = false;
            BackColor = Color.FromArgb(245, 245, 239);
            Font = new Font("Segoe UI", 9.5f);

            var lblTitle = new Label
            {
                Text = "Desinstalar Fech\u00f4 ERP",
                Font = new Font("Segoe UI", 13f, FontStyle.Bold),
                ForeColor = Color.FromArgb(27, 67, 50),
                AutoSize = true,
                Location = new Point(22, 18)
            };

            var lblDesc = new Label
            {
                Text = "Isso remover\u00e1 o aplicativo cliente, o servi\u00e7o do servidor Fech\u00f4 ERP, a regra de firewall e os atalhos.\nO banco de dados PostgreSQL n\u00e3o ser\u00e1 desinstalado automaticamente para proteger seus dados.",
                AutoSize = false,
                Size = new Size(424, 60),
                Location = new Point(22, 52)
            };

            _chkRemoveData = new CheckBox
            {
                Text = "Tamb\u00e9m remover configura\u00e7\u00f5es, certificados e logs em C:\\ProgramData\\FechoERP",
                Checked = false,
                AutoSize = true,
                Location = new Point(22, 122)
            };

            _lblStatus = new Label
            {
                Text = "",
                AutoSize = false,
                Size = new Size(424, 24),
                Location = new Point(22, 152),
                ForeColor = Color.FromArgb(45, 106, 79)
            };

            _btnUninstall = new Button
            {
                Text = "Desinstalar",
                Size = new Size(120, 34),
                Location = new Point(216, 178),
                BackColor = Color.Firebrick,
                ForeColor = Color.White,
                FlatStyle = FlatStyle.Flat
            };
            _btnUninstall.FlatAppearance.BorderSize = 0;
            _btnUninstall.Click += OnUninstallClick;

            var btnCancel = new Button
            {
                Text = "Cancelar",
                Size = new Size(100, 34),
                Location = new Point(346, 178)
            };
            btnCancel.Click += delegate { Close(); };

            Controls.AddRange(new Control[] { lblTitle, lblDesc, _chkRemoveData, _lblStatus, _btnUninstall, btnCancel });
        }

        private void OnUninstallClick(object sender, EventArgs e)
        {
            _btnUninstall.Enabled = false;
            _lblStatus.Text = "Parando servi\u00e7os e removendo arquivos...";
            Application.DoEvents();

            try
            {
                // 1. Stop & remove Windows Service
                try
                {
                    foreach (var svc in ServiceController.GetServices())
                    {
                        if (string.Equals(svc.ServiceName, ServiceName, StringComparison.OrdinalIgnoreCase))
                        {
                            if (svc.Status != ServiceControllerStatus.Stopped)
                            {
                                svc.Stop();
                                svc.WaitForStatus(ServiceControllerStatus.Stopped, TimeSpan.FromSeconds(15));
                            }
                            RunQuiet("sc.exe", "delete " + ServiceName);
                            Thread.Sleep(1000);
                            break;
                        }
                    }
                }
                catch { }

                // 2. Remove Firewall rule
                RunQuiet("netsh.exe", "advfirewall firewall delete rule name=\"" + FirewallRuleName + "\"");

                // 3. Remove shortcuts
                string desktopLnk = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.CommonDesktopDirectory), "Fech\u00f4 ERP.lnk");
                if (File.Exists(desktopLnk)) File.Delete(desktopLnk);

                string startDir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.CommonPrograms), "Fech\u00f4 ERP");
                if (Directory.Exists(startDir)) Directory.Delete(startDir, true);

                // 4. Optional ProgramData cleanup
                if (_chkRemoveData.Checked)
                {
                    string dataDir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.CommonApplicationData), "FechoERP");
                    if (Directory.Exists(dataDir)) Directory.Delete(dataDir, true);
                }

                // 5. Remove Registry entry
                string installDir = AppDomain.CurrentDomain.BaseDirectory.TrimEnd('\\', '/');
                using (var key = Registry.LocalMachine.OpenSubKey(UninstallRegKey))
                {
                    if (key != null)
                    {
                        object loc = key.GetValue("InstallLocation");
                        if (loc != null && !string.IsNullOrEmpty(loc.ToString()))
                        {
                            installDir = loc.ToString();
                        }
                    }
                }
                Registry.LocalMachine.DeleteSubKeyTree(UninstallRegKey, false);

                // 6. Schedule self-delete of InstallDir after this exe exits
                if (Directory.Exists(installDir))
                {
                    var psi = new ProcessStartInfo
                    {
                        FileName = "cmd.exe",
                        Arguments = "/C ping 127.0.0.1 -n 3 > nul & rmdir /S /Q \"" + installDir + "\"",
                        CreateNoWindow = true,
                        UseShellExecute = false
                    };
                    Process.Start(psi);
                }

                MessageBox.Show("Fech\u00f4 ERP foi desinstalado com sucesso.", "Fech\u00f4 ERP", MessageBoxButtons.OK, MessageBoxIcon.Information);
                Close();
            }
            catch (Exception ex)
            {
                MessageBox.Show("Erro durante a desinstala\u00e7\u00e3o: " + ex.Message, "Fech\u00f4 ERP", MessageBoxButtons.OK, MessageBoxIcon.Error);
                _btnUninstall.Enabled = true;
            }
        }

        private static void RunQuiet(string exe, string args)
        {
            try
            {
                var psi = new ProcessStartInfo
                {
                    FileName = exe,
                    Arguments = args,
                    UseShellExecute = false,
                    CreateNoWindow = true
                };
                using (var p = Process.Start(psi))
                {
                    p.WaitForExit(10000);
                }
            }
            catch { }
        }

        [STAThread]
        public static void Main()
        {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Application.Run(new UninstallerForm());
        }
    }
}

