using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Text.RegularExpressions;
using System.Threading;
using System.Windows.Forms;

namespace FechoERP.Installer
{
    public class WizardForm : Form
    {
        private readonly InstallConfig _cfg;
        private readonly List<Panel> _pages = new List<Panel>();
        private readonly List<Label> _stepLabels = new List<Label>();
        private int _currentStep;
        private bool _installing;
        private InstallResult _installResult;

        // Colors
        private readonly Color _bgCream = Color.FromArgb(245, 245, 239);
        private readonly Color _sidebarGreen = Color.FromArgb(27, 67, 50);
        private readonly Color _accentGreen = Color.FromArgb(45, 106, 79);
        private readonly Color _textDark = Color.FromArgb(30, 35, 32);
        private readonly Color _textMuted = Color.FromArgb(95, 105, 98);

        // Layout
        private Panel _contentHost;
        private Button _btnBack;
        private Button _btnNext;
        private Button _btnCancel;

        // Step 0 controls
        private RadioButton _rbBoth;
        private RadioButton _rbServerOnly;
        private RadioButton _rbClientOnly;
        private TextBox _txtInstallDir;
        private CheckBox _chkDesktopShortcut;
        private CheckBox _chkStartMenuShortcut;

        // Step 1 (Postgres) controls
        private Label _lblPgDetected;
        private RadioButton _rbPgDownload;
        private RadioButton _rbPgExisting;
        private TextBox _txtPgUrl;
        private TextBox _txtPgHost;
        private NumericUpDown _numPgPort;
        private TextBox _txtPgUser;
        private TextBox _txtPgPassword;
        private TextBox _txtPgDb;

        // Step 2 (Network & TLS) controls
        private ComboBox _cmbServerHost;
        private NumericUpDown _numServerPort;
        private CheckBox _chkFirewall;
        private RadioButton _rbTlsAuto;
        private RadioButton _rbTlsCustom;
        private CheckBox _chkExportCaDesktop;
        private TextBox _txtCustomCert;
        private TextBox _txtCustomKey;
        private Panel _pnlCustomPem;

        // Step 3 (Manager) controls
        private CheckBox _chkCreateManager;
        private Panel _pnlManagerFields;
        private TextBox _txtMgrUser;
        private TextBox _txtMgrName;
        private TextBox _txtMgrPass;
        private TextBox _txtMgrPassConfirm;
        private TextBox _txtMgrPin;

        // Step 4 (Client-only) controls
        private TextBox _txtClientUrl;
        private TextBox _txtClientCa;
        private Label _lblClientTestResult;

        // Step 5 (Progress) controls
        private Label _lblProgressStatus;
        private ProgressBar _progressBar;
        private TextBox _txtInstallLog;

        // Step 6 (Finish) controls
        private Label _lblFinishTitle;
        private TextBox _txtFinishSummary;
        private CheckBox _chkLaunchClient;

        public WizardForm(InstallConfig cfg)
        {
            _cfg = cfg;
            Text = "Instalador do Fech\u00f4 ERP";
            ClientSize = new Size(900, 590);
            MinimumSize = new Size(860, 560);
            StartPosition = FormStartPosition.CenterScreen;
            FormBorderStyle = FormBorderStyle.Sizable;
            MaximizeBox = true;
            BackColor = _bgCream;
            Font = new Font("Segoe UI", 9.5f);

            BuildShell();
            BuildPages();
            DetectPostgresDefaults();
            ShowStep(0);
        }

        private void BuildShell()
        {
            // Left Sidebar
            var sidebar = new Panel
            {
                Dock = DockStyle.Left,
                Width = 220,
                BackColor = _sidebarGreen,
                Padding = new Padding(18, 22, 14, 18)
            };

            var lblBrand = new Label
            {
                Text = "Fech\u00f4 ERP",
                ForeColor = Color.White,
                Font = new Font("Segoe UI", 16f, FontStyle.Bold),
                AutoSize = true,
                Location = new Point(18, 20)
            };
            var lblSub = new Label
            {
                Text = "Instalador Unificado\nServidor & Cliente",
                UseMnemonic = false,
                ForeColor = Color.FromArgb(190, 225, 205),
                Font = new Font("Segoe UI", 9f),
                AutoSize = true,
                Location = new Point(19, 54)
            };
            sidebar.Controls.Add(lblBrand);
            sidebar.Controls.Add(lblSub);

            string[] stepNames = new[]
            {
                "1. Perfil de Instala\u00e7\u00e3o",
                "2. PostgreSQL",
                "3. Rede e HTTPS",
                "4. Primeiro Gerente",
                "5. Conex\u00e3o do Cliente",
                "6. Instala\u00e7\u00e3o",
                "7. Conclus\u00e3o"
            };

            for (int i = 0; i < stepNames.Length; i++)
            {
                var lbl = new Label
                {
                    Text = stepNames[i],
                    ForeColor = Color.FromArgb(170, 200, 185),
                    Font = new Font("Segoe UI", 9.5f),
                    AutoSize = false,
                    Size = new Size(188, 30),
                    Location = new Point(16, 118 + (i * 34)),
                    TextAlign = ContentAlignment.MiddleLeft
                };
                _stepLabels.Add(lbl);
                sidebar.Controls.Add(lbl);
            }

            // Bottom Footer
            var footer = new Panel
            {
                Dock = DockStyle.Bottom,
                Height = 62,
                BackColor = Color.White,
                Padding = new Padding(16, 12, 16, 12)
            };
            var sep = new Panel { Dock = DockStyle.Top, Height = 1, BackColor = Color.FromArgb(220, 224, 218) };
            footer.Controls.Add(sep);

            _btnCancel = new Button
            {
                Text = "Cancelar",
                Size = new Size(100, 34),
                Location = new Point(16, 14),
                FlatStyle = FlatStyle.System
            };
            _btnCancel.Click += delegate
            {
                if (_installing) return;
                if (_currentStep == 6 || MessageBox.Show("Deseja cancelar a instala\u00e7\u00e3o?", "Fech\u00f4 ERP", MessageBoxButtons.YesNo, MessageBoxIcon.Question) == DialogResult.Yes)
                {
                    Close();
                }
            };

            var rightButtons = new FlowLayoutPanel
            {
                Dock = DockStyle.Right,
                FlowDirection = FlowDirection.LeftToRight,
                WrapContents = false,
                AutoSize = true,
                AutoSizeMode = AutoSizeMode.GrowAndShrink,
                Padding = new Padding(0, 2, 0, 0),
                BackColor = Color.White
            };

            _btnBack = new Button
            {
                Text = "< Voltar",
                Size = new Size(100, 34),
                Margin = new Padding(0, 0, 8, 0),
                FlatStyle = FlatStyle.System
            };
            _btnBack.Click += OnBackClick;

            _btnNext = new Button
            {
                Text = "Avan\u00e7ar >",
                Size = new Size(130, 34),
                Margin = new Padding(0),
                BackColor = _accentGreen,
                ForeColor = Color.White,
                FlatStyle = FlatStyle.Flat
            };
            _btnNext.FlatAppearance.BorderSize = 0;
            _btnNext.Click += OnNextClick;

            rightButtons.Controls.Add(_btnBack);
            rightButtons.Controls.Add(_btnNext);

            footer.Controls.Add(_btnCancel);
            footer.Controls.Add(rightButtons);

            // Right Container
            var rightPanel = new Panel { Dock = DockStyle.Fill, BackColor = _bgCream };
            _contentHost = new Panel
            {
                Dock = DockStyle.Fill,
                Padding = new Padding(26, 20, 26, 14),
                BackColor = _bgCream
            };
            rightPanel.Controls.Add(_contentHost);
            rightPanel.Controls.Add(footer);

            Controls.Add(rightPanel);
            Controls.Add(sidebar);
        }

        private Panel CreatePage(string title, string subtitle)
        {
            var panel = new Panel { Dock = DockStyle.Fill, BackColor = _bgCream, Visible = false };
            var lblT = new Label
            {
                Text = title,
                Font = new Font("Segoe UI", 14f, FontStyle.Bold),
                ForeColor = _textDark,
                AutoSize = true,
                Location = new Point(0, 0)
            };
            var lblS = new Label
            {
                Text = subtitle,
                Font = new Font("Segoe UI", 9.5f),
                ForeColor = _textMuted,
                AutoSize = false,
                Size = new Size(560, 36),
                Location = new Point(0, 30)
            };
            panel.Controls.Add(lblT);
            panel.Controls.Add(lblS);
            _contentHost.Controls.Add(panel);
            _pages.Add(panel);
            return panel;
        }

        private void BuildPages()
        {
            BuildStep0Profile();
            BuildStep1Postgres();
            BuildStep2NetworkTls();
            BuildStep3Manager();
            BuildStep4ClientOnly();
            BuildStep5Progress();
            BuildStep6Finish();
        }

        private void BuildStep0Profile()
        {
            var p = CreatePage("Bem-vindo ao Fech\u00f4 ERP", "Escolha o que deseja instalar neste computador.");

            _rbBoth = new RadioButton
            {
                Text = "Servidor + Cliente (Recomendado para o PC principal da loja)",
                Font = new Font("Segoe UI", 10f, FontStyle.Bold),
                ForeColor = _textDark,
                Checked = true,
                AutoSize = false,
                Size = new Size(610, 24),
                Location = new Point(4, 74)
            };
            var lblBothDesc = new Label
            {
                Text = "Instala o banco PostgreSQL, o servi\u00e7o do servidor local com HTTPS e o aplicativo desktop.",
                ForeColor = _textMuted,
                AutoSize = false,
                Size = new Size(590, 34),
                Location = new Point(26, 98)
            };

            _rbServerOnly = new RadioButton
            {
                Text = "Somente Servidor (M\u00e1quina dedicada da loja)",
                Font = new Font("Segoe UI", 10f, FontStyle.Bold),
                ForeColor = _textDark,
                AutoSize = false,
                Size = new Size(610, 24),
                Location = new Point(4, 138)
            };
            var lblSrvDesc = new Label
            {
                Text = "Instala PostgreSQL, Node.js embutido, certificado HTTPS e servi\u00e7o Windows sem abrir interface desktop.",
                ForeColor = _textMuted,
                AutoSize = false,
                Size = new Size(590, 34),
                Location = new Point(26, 162)
            };

            _rbClientOnly = new RadioButton
            {
                Text = "Somente Cliente (Terminais / Caixas / Cozinha na rede local)",
                Font = new Font("Segoe UI", 10f, FontStyle.Bold),
                ForeColor = _textDark,
                AutoSize = false,
                Size = new Size(610, 24),
                Location = new Point(4, 202)
            };
            var lblCliDesc = new Label
            {
                Text = "Instala apenas o aplicativo desktop Electron e conecta ao servidor j\u00e1 instalado na rede.",
                ForeColor = _textMuted,
                AutoSize = false,
                Size = new Size(590, 34),
                Location = new Point(26, 226)
            };

            var lblDir = new Label { Text = "Pasta de instala\u00e7\u00e3o:", AutoSize = true, Location = new Point(4, 272), ForeColor = _textDark };
            _txtInstallDir = new TextBox { Text = _cfg.InstallDir, Location = new Point(4, 294), Width = 490 };
            var btnBrowse = new Button { Text = "Procurar...", Location = new Point(502, 292), Size = new Size(96, 28) };
            btnBrowse.Click += delegate
            {
                using (var dlg = new FolderBrowserDialog { SelectedPath = _txtInstallDir.Text })
                {
                    if (dlg.ShowDialog() == DialogResult.OK) _txtInstallDir.Text = dlg.SelectedPath;
                }
            };

            _chkDesktopShortcut = new CheckBox
            {
                Text = "Criar atalho na \u00c1rea de Trabalho",
                Checked = true,
                AutoSize = true,
                Location = new Point(4, 336)
            };
            _chkStartMenuShortcut = new CheckBox
            {
                Text = "Criar atalhos no Menu Iniciar",
                Checked = true,
                AutoSize = true,
                Location = new Point(4, 364)
            };

            p.Controls.AddRange(new Control[] {
                _rbBoth, lblBothDesc, _rbServerOnly, lblSrvDesc, _rbClientOnly, lblCliDesc,
                lblDir, _txtInstallDir, btnBrowse, _chkDesktopShortcut, _chkStartMenuShortcut
            });
        }

        private void BuildStep1Postgres()
        {
            var p = CreatePage("Configura\u00e7\u00e3o do PostgreSQL", "O servidor do Fech\u00f4 ERP utiliza PostgreSQL como banco de dados oficial.");

            _lblPgDetected = new Label
            {
                Text = "Verificando instala\u00e7\u00f5es locais do PostgreSQL...",
                BackColor = Color.FromArgb(232, 241, 235),
                ForeColor = _sidebarGreen,
                Padding = new Padding(8, 6, 8, 6),
                AutoSize = false,
                Size = new Size(540, 32),
                Location = new Point(4, 72)
            };

            _rbPgDownload = new RadioButton
            {
                Text = "Baixar e instalar PostgreSQL 16 (EDB oficial) automaticamente",
                Font = new Font("Segoe UI", 9.5f, FontStyle.Bold),
                AutoSize = true,
                Location = new Point(4, 114),
                Checked = true
            };
            _rbPgExisting = new RadioButton
            {
                Text = "Usar PostgreSQL j\u00e1 instalado neste computador ou na rede",
                Font = new Font("Segoe UI", 9.5f, FontStyle.Bold),
                AutoSize = true,
                Location = new Point(4, 140)
            };

            var lblUrl = new Label { Text = "URL do instalador oficial (EDB):", AutoSize = true, Location = new Point(4, 174) };
            _txtPgUrl = new TextBox { Text = _cfg.PgDownloadUrl, Location = new Point(4, 194), Width = 540 };

            var lblHost = new Label { Text = "Host:", AutoSize = true, Location = new Point(4, 232) };
            _txtPgHost = new TextBox { Text = _cfg.PgHost, Location = new Point(4, 252), Width = 200 };

            var lblPort = new Label { Text = "Porta:", AutoSize = true, Location = new Point(220, 232) };
            _numPgPort = new NumericUpDown { Minimum = 1024, Maximum = 65535, Value = _cfg.PgPort, Location = new Point(220, 252), Width = 90 };

            var lblDb = new Label { Text = "Nome do Banco:", AutoSize = true, Location = new Point(326, 232) };
            _txtPgDb = new TextBox { Text = _cfg.PgDatabase, Location = new Point(326, 252), Width = 218 };

            var lblUser = new Label { Text = "Usu\u00e1rio Administrador (Superuser):", AutoSize = true, Location = new Point(4, 290) };
            _txtPgUser = new TextBox { Text = _cfg.PgAdminUser, Location = new Point(4, 310), Width = 200 };

            var lblPass = new Label { Text = "Senha do Superuser (definir ou informar existente):", AutoSize = true, Location = new Point(220, 290) };
            _txtPgPassword = new TextBox { Text = "", UseSystemPasswordChar = true, Location = new Point(220, 310), Width = 324 };

            var lblHint = new Label
            {
                Text = "O assistente criar\u00e1 automaticamente o banco, as migra\u00e7\u00f5es e o papel restrito 'fecho_app' com senha segura de 32 caracteres.",
                ForeColor = _textMuted,
                AutoSize = false,
                Size = new Size(540, 40),
                Location = new Point(4, 352)
            };

            EventHandler togglePg = delegate
            {
                bool dl = _rbPgDownload.Checked;
                _txtPgUrl.Enabled = dl;
                _txtPgHost.Enabled = !dl;
                _txtPgUser.Enabled = !dl;
                if (dl)
                {
                    _txtPgHost.Text = "127.0.0.1";
                    _txtPgUser.Text = "postgres";
                }
            };
            _rbPgDownload.CheckedChanged += togglePg;
            _rbPgExisting.CheckedChanged += togglePg;

            p.Controls.AddRange(new Control[] {
                _lblPgDetected, _rbPgDownload, _rbPgExisting, lblUrl, _txtPgUrl,
                lblHost, _txtPgHost, lblPort, _numPgPort, lblDb, _txtPgDb,
                lblUser, _txtPgUser, lblPass, _txtPgPassword, lblHint
            });
        }

        private void BuildStep2NetworkTls()
        {
            var p = CreatePage("Rede Local e Certificado HTTPS", "Configure o endere\u00e7o do servidor e o certificado confi\u00e1vel exigido pelo cliente desktop.");

            var lblHost = new Label { Text = "Nome ou IP principal do servidor na rede local:", AutoSize = true, Location = new Point(4, 74) };
            _cmbServerHost = new ComboBox { Location = new Point(4, 96), Width = 320, DropDownStyle = ComboBoxStyle.DropDown };
            _cmbServerHost.Items.Add(Environment.MachineName.ToLowerInvariant());
            foreach (string ip in WindowsIntegration.GetLocalLanIps())
            {
                _cmbServerHost.Items.Add(ip);
            }
            _cmbServerHost.Items.Add("localhost");
            _cmbServerHost.Text = _cfg.ServerHostName;

            var lblPort = new Label { Text = "Porta HTTPS:", AutoSize = true, Location = new Point(340, 74) };
            _numServerPort = new NumericUpDown { Minimum = 1, Maximum = 65535, Value = _cfg.ServerPort, Location = new Point(340, 96), Width = 100 };

            _chkFirewall = new CheckBox
            {
                Text = "Liberar esta porta automaticamente no Firewall do Windows (rede local)",
                Checked = true,
                AutoSize = true,
                Location = new Point(4, 134)
            };

            _rbTlsAuto = new RadioButton
            {
                Text = "Gerar certificado HTTPS local autom\u00e1tico (CA pr\u00f3pria do Fech\u00f4) - Recomendado",
                Font = new Font("Segoe UI", 9.5f, FontStyle.Bold),
                Checked = true,
                AutoSize = true,
                Location = new Point(4, 174)
            };

            _chkExportCaDesktop = new CheckBox
            {
                Text = "Exportar 'Fecho-ERP-Certificado-CA.cer' na \u00c1rea de Trabalho (para copiar aos PCs clientes)",
                Checked = true,
                AutoSize = true,
                Location = new Point(24, 200)
            };

            _rbTlsCustom = new RadioButton
            {
                Text = "Op\u00e7\u00e3o avan\u00e7ada: importar certificado e chave (.pem) pr\u00f3prios",
                Font = new Font("Segoe UI", 9.5f, FontStyle.Bold),
                AutoSize = true,
                Location = new Point(4, 236)
            };

            _pnlCustomPem = new Panel { Location = new Point(20, 264), Size = new Size(524, 106), Enabled = false };
            var lblCert = new Label { Text = "Certificado (.pem/.crt):", AutoSize = true, Location = new Point(0, 4) };
            _txtCustomCert = new TextBox { Location = new Point(0, 24), Width = 420 };
            var btnCert = new Button { Text = "Procurar...", Location = new Point(428, 22), Size = new Size(90, 26) };
            btnCert.Click += delegate
            {
                using (var dlg = new OpenFileDialog { Filter = "Certificados PEM (*.pem;*.crt)|*.pem;*.crt|Todos (*.*)|*.*" })
                {
                    if (dlg.ShowDialog() == DialogResult.OK) _txtCustomCert.Text = dlg.FileName;
                }
            };

            var lblKey = new Label { Text = "Chave Privada (.key/.pem):", AutoSize = true, Location = new Point(0, 56) };
            _txtCustomKey = new TextBox { Location = new Point(0, 76), Width = 420 };
            var btnKey = new Button { Text = "Procurar...", Location = new Point(428, 74), Size = new Size(90, 26) };
            btnKey.Click += delegate
            {
                using (var dlg = new OpenFileDialog { Filter = "Chaves Privadas (*.key;*.pem)|*.key;*.pem|Todos (*.*)|*.*" })
                {
                    if (dlg.ShowDialog() == DialogResult.OK) _txtCustomKey.Text = dlg.FileName;
                }
            };
            _pnlCustomPem.Controls.AddRange(new Control[] { lblCert, _txtCustomCert, btnCert, lblKey, _txtCustomKey, btnKey });

            EventHandler toggleTls = delegate
            {
                _chkExportCaDesktop.Enabled = _rbTlsAuto.Checked;
                _pnlCustomPem.Enabled = _rbTlsCustom.Checked;
            };
            _rbTlsAuto.CheckedChanged += toggleTls;
            _rbTlsCustom.CheckedChanged += toggleTls;

            p.Controls.AddRange(new Control[] {
                lblHost, _cmbServerHost, lblPort, _numServerPort, _chkFirewall,
                _rbTlsAuto, _chkExportCaDesktop, _rbTlsCustom, _pnlCustomPem
            });
        }

        private void BuildStep3Manager()
        {
            var p = CreatePage("Primeiro Gerente da Loja", "Crie a conta administrativa inicial para acessar o Fech\u00f4 ERP.");

            _chkCreateManager = new CheckBox
            {
                Text = "Criar usu\u00e1rio Gerente inicial (desmarque se estiver reutilizando um banco j\u00e1 populado)",
                Checked = true,
                AutoSize = true,
                Location = new Point(4, 76)
            };

            _pnlManagerFields = new Panel { Location = new Point(4, 110), Size = new Size(540, 260) };

            var lblU = new Label { Text = "Login (m\u00ednimo 3 caracteres):", AutoSize = true, Location = new Point(0, 0) };
            _txtMgrUser = new TextBox { Text = _cfg.ManagerUsername, Location = new Point(0, 20), Width = 240 };

            var lblN = new Label { Text = "Nome completo:", AutoSize = true, Location = new Point(260, 0) };
            _txtMgrName = new TextBox { Text = _cfg.ManagerName, Location = new Point(260, 20), Width = 276 };

            var lblP = new Label { Text = "Senha (m\u00ednimo 12 caracteres):", AutoSize = true, Location = new Point(0, 62) };
            _txtMgrPass = new TextBox { UseSystemPasswordChar = true, Location = new Point(0, 82), Width = 240 };

            var lblPC = new Label { Text = "Confirmar senha:", AutoSize = true, Location = new Point(260, 62) };
            _txtMgrPassConfirm = new TextBox { UseSystemPasswordChar = true, Location = new Point(260, 82), Width = 276 };

            var lblPin = new Label { Text = "PIN de autoriza\u00e7\u00e3o (6 a 12 d\u00edgitos num\u00e9ricos):", AutoSize = true, Location = new Point(0, 124) };
            _txtMgrPin = new TextBox { UseSystemPasswordChar = true, Location = new Point(0, 144), Width = 240, MaxLength = 12 };

            var lblNote = new Label
            {
                Text = "Por seguran\u00e7a, o Fech\u00f4 ERP n\u00e3o possui senha padr\u00e3o. Guarde esta senha e PIN em local seguro.",
                ForeColor = _textMuted,
                AutoSize = false,
                Size = new Size(536, 40),
                Location = new Point(0, 188)
            };

            _pnlManagerFields.Controls.AddRange(new Control[] {
                lblU, _txtMgrUser, lblN, _txtMgrName, lblP, _txtMgrPass, lblPC, _txtMgrPassConfirm, lblPin, _txtMgrPin, lblNote
            });

            _chkCreateManager.CheckedChanged += delegate { _pnlManagerFields.Enabled = _chkCreateManager.Checked; };

            p.Controls.Add(_chkCreateManager);
            p.Controls.Add(_pnlManagerFields);
        }

        private void BuildStep4ClientOnly()
        {
            var p = CreatePage("Conex\u00e3o ao Servidor da Loja", "Informe o endere\u00e7o HTTPS do servidor Fech\u00f4 ERP na rede local.");

            var lblUrl = new Label { Text = "Endere\u00e7o HTTPS do Servidor (ex.: https://192.168.1.10:4310):", AutoSize = true, Location = new Point(4, 80) };
            _txtClientUrl = new TextBox { Text = "https://", Location = new Point(4, 102), Width = 540 };

            var lblCa = new Label { Text = "Certificado CA do servidor (Fecho-ERP-Certificado-CA.cer) - opcional se j\u00e1 confiado:", AutoSize = true, Location = new Point(4, 146) };
            _txtClientCa = new TextBox { Location = new Point(4, 168), Width = 440 };
            var btnCa = new Button { Text = "Procurar...", Location = new Point(452, 166), Size = new Size(92, 26) };
            btnCa.Click += delegate
            {
                using (var dlg = new OpenFileDialog { Filter = "Certificado CA (*.cer;*.crt)|*.cer;*.crt|Todos (*.*)|*.*" })
                {
                    if (dlg.ShowDialog() == DialogResult.OK) _txtClientCa.Text = dlg.FileName;
                }
            };

            var btnTest = new Button
            {
                Text = "Importar CA e Testar Conex\u00e3o",
                Location = new Point(4, 212),
                Size = new Size(210, 32),
                BackColor = _accentGreen,
                ForeColor = Color.White,
                FlatStyle = FlatStyle.Flat
            };
            btnTest.FlatAppearance.BorderSize = 0;

            _lblClientTestResult = new Label
            {
                Text = "",
                AutoSize = false,
                Size = new Size(540, 64),
                Location = new Point(4, 256),
                ForeColor = _textDark
            };

            btnTest.Click += delegate
            {
                _lblClientTestResult.ForeColor = _textMuted;
                _lblClientTestResult.Text = "Testando conex\u00e3o...";
                Application.DoEvents();
                try
                {
                    if (!string.IsNullOrWhiteSpace(_txtClientCa.Text) && File.Exists(_txtClientCa.Text))
                    {
                        WindowsIntegration.InstallRootCertificate(_txtClientCa.Text, null);
                    }
                    string msg;
                    bool ok = WindowsIntegration.TestHealthEndpoint(_txtClientUrl.Text.Trim(), out msg);
                    _lblClientTestResult.ForeColor = ok ? _accentGreen : Color.Firebrick;
                    _lblClientTestResult.Text = msg;
                }
                catch (Exception ex)
                {
                    _lblClientTestResult.ForeColor = Color.Firebrick;
                    _lblClientTestResult.Text = ex.Message;
                }
            };

            p.Controls.AddRange(new Control[] { lblUrl, _txtClientUrl, lblCa, _txtClientCa, btnCa, btnTest, _lblClientTestResult });
        }

        private void BuildStep5Progress()
        {
            var p = CreatePage("Instalando o Fech\u00f4 ERP", "Aguarde enquanto os componentes s\u00e3o instalados e configurados.");

            _lblProgressStatus = new Label
            {
                Text = "Preparando instala\u00e7\u00e3o...",
                AutoSize = false,
                Size = new Size(540, 24),
                Location = new Point(4, 78),
                Font = new Font("Segoe UI", 9.5f, FontStyle.Bold),
                ForeColor = _sidebarGreen
            };

            _progressBar = new ProgressBar
            {
                Location = new Point(4, 108),
                Size = new Size(540, 24),
                Minimum = 0,
                Maximum = 100
            };

            _txtInstallLog = new TextBox
            {
                Location = new Point(4, 146),
                Size = new Size(540, 260),
                Multiline = true,
                ReadOnly = true,
                ScrollBars = ScrollBars.Vertical,
                Font = new Font("Consolas", 8.5f),
                BackColor = Color.White
            };

            p.Controls.AddRange(new Control[] { _lblProgressStatus, _progressBar, _txtInstallLog });
        }

        private void BuildStep6Finish()
        {
            var p = CreatePage("Instala\u00e7\u00e3o Conclu\u00edda", "");

            _lblFinishTitle = new Label
            {
                Text = "Fech\u00f4 ERP instalado com sucesso!",
                Font = new Font("Segoe UI", 12f, FontStyle.Bold),
                ForeColor = _accentGreen,
                AutoSize = true,
                Location = new Point(4, 72)
            };

            _txtFinishSummary = new TextBox
            {
                Location = new Point(4, 106),
                Size = new Size(540, 230),
                Multiline = true,
                ReadOnly = true,
                ScrollBars = ScrollBars.Vertical,
                BackColor = Color.White,
                Font = new Font("Segoe UI", 9.5f)
            };

            _chkLaunchClient = new CheckBox
            {
                Text = "Abrir o Fech\u00f4 ERP ao concluir",
                Checked = true,
                AutoSize = true,
                Location = new Point(4, 352)
            };

            p.Controls.AddRange(new Control[] { _lblFinishTitle, _txtFinishSummary, _chkLaunchClient });
        }

        private void DetectPostgresDefaults()
        {
            var detected = PostgresHelper.DetectLocalPostgres();
            _lblPgDetected.Text = detected.Summary;
            if (detected.Found)
            {
                _rbPgExisting.Checked = true;
            }
            else
            {
                _rbPgDownload.Checked = true;
            }
        }

        private void ShowStep(int step)
        {
            _currentStep = step;
            for (int i = 0; i < _pages.Count; i++)
            {
                _pages[i].Visible = (i == step);
                _stepLabels[i].ForeColor = (i == step) ? Color.White : Color.FromArgb(165, 198, 180);
                _stepLabels[i].Font = new Font("Segoe UI", 9.5f, (i == step) ? FontStyle.Bold : FontStyle.Regular);
            }

            _btnBack.Enabled = (step > 0 && step < 5);
            _btnCancel.Enabled = (step != 5);

            if (step == 6)
            {
                _btnNext.Text = "Concluir";
                _btnNext.Enabled = true;
                _btnCancel.Visible = false;
            }
            else if (step == 5)
            {
                _btnNext.Text = "Instalando...";
                _btnNext.Enabled = false;
            }
            else if ((step == 3 && _cfg.IncludesServer) || (step == 4 && _cfg.Mode == InstallMode.ClientOnly))
            {
                _btnNext.Text = "Instalar";
                _btnNext.Enabled = true;
            }
            else
            {
                _btnNext.Text = "Avan\u00e7ar >";
                _btnNext.Enabled = true;
            }
        }

        private void SyncConfigFromCurrentStep()
        {
            if (_currentStep == 0)
            {
                if (_rbBoth.Checked) _cfg.Mode = InstallMode.ServerAndClient;
                else if (_rbServerOnly.Checked) _cfg.Mode = InstallMode.ServerOnly;
                else _cfg.Mode = InstallMode.ClientOnly;

                _cfg.InstallDir = _txtInstallDir.Text.Trim();
                _cfg.CreateDesktopShortcut = _chkDesktopShortcut.Checked;
                _cfg.CreateStartMenuShortcut = _chkStartMenuShortcut.Checked;
            }
            else if (_currentStep == 1)
            {
                _cfg.PgMode = _rbPgDownload.Checked ? PostgresMode.DownloadAndInstall : PostgresMode.UseExisting;
                _cfg.PgDownloadUrl = _txtPgUrl.Text.Trim();
                _cfg.PgHost = _txtPgHost.Text.Trim();
                _cfg.PgPort = (int)_numPgPort.Value;
                _cfg.PgAdminUser = _txtPgUser.Text.Trim();
                _cfg.PgAdminPassword = _txtPgPassword.Text;
                _cfg.PgDatabase = _txtPgDb.Text.Trim();
            }
            else if (_currentStep == 2)
            {
                _cfg.ServerHostName = _cmbServerHost.Text.Trim();
                _cfg.ServerPort = (int)_numServerPort.Value;
                _cfg.ConfigureFirewall = _chkFirewall.Checked;
                _cfg.CertificateMode = _rbTlsAuto.Checked ? TlsMode.AutoGenerate : TlsMode.ImportCustomPem;
                _cfg.ExportCaToDesktop = _chkExportCaDesktop.Checked;
                _cfg.CustomCertPath = _txtCustomCert.Text.Trim();
                _cfg.CustomKeyPath = _txtCustomKey.Text.Trim();
            }
            else if (_currentStep == 3)
            {
                _cfg.CreateInitialManager = _chkCreateManager.Checked;
                _cfg.ManagerUsername = _txtMgrUser.Text.Trim();
                _cfg.ManagerName = _txtMgrName.Text.Trim();
                _cfg.ManagerPassword = _txtMgrPass.Text;
                _cfg.ManagerPin = _txtMgrPin.Text.Trim();
            }
            else if (_currentStep == 4)
            {
                _cfg.ClientServerUrl = _txtClientUrl.Text.Trim();
                _cfg.ClientCaCertPath = _txtClientCa.Text.Trim();
            }
        }

        private bool ValidateCurrentStep()
        {
            if (_currentStep == 0)
            {
                if (string.IsNullOrWhiteSpace(_cfg.InstallDir))
                {
                    MessageBox.Show("Informe a pasta de instala\u00e7\u00e3o.", "Valida\u00e7\u00e3o", MessageBoxButtons.OK, MessageBoxIcon.Warning);
                    return false;
                }
            }
            else if (_currentStep == 1)
            {
                if (string.IsNullOrWhiteSpace(_cfg.PgAdminPassword))
                {
                    MessageBox.Show("Informe a senha do superusu\u00e1rio do PostgreSQL.", "Valida\u00e7\u00e3o", MessageBoxButtons.OK, MessageBoxIcon.Warning);
                    return false;
                }
                if (_cfg.PgMode == PostgresMode.DownloadAndInstall && _cfg.PgAdminPassword.Length < 8)
                {
                    MessageBox.Show("Para uma nova instala\u00e7\u00e3o do PostgreSQL, use uma senha com pelo menos 8 caracteres.", "Valida\u00e7\u00e3o", MessageBoxButtons.OK, MessageBoxIcon.Warning);
                    return false;
                }
                if (!Regex.IsMatch(_cfg.PgDatabase, "^[a-zA-Z_][a-zA-Z0-9_]{0,62}$"))
                {
                    MessageBox.Show("Nome de banco inv\u00e1lido. Use apenas letras, n\u00fameros e underscore.", "Valida\u00e7\u00e3o", MessageBoxButtons.OK, MessageBoxIcon.Warning);
                    return false;
                }
            }
            else if (_currentStep == 2)
            {
                if (string.IsNullOrWhiteSpace(_cfg.ServerHostName))
                {
                    MessageBox.Show("Informe o nome ou IP do servidor na rede local.", "Valida\u00e7\u00e3o", MessageBoxButtons.OK, MessageBoxIcon.Warning);
                    return false;
                }
                if (_cfg.CertificateMode == TlsMode.ImportCustomPem)
                {
                    if (!File.Exists(_cfg.CustomCertPath) || !File.Exists(_cfg.CustomKeyPath))
                    {
                        MessageBox.Show("Selecione arquivos v\u00e1lidos de certificado (.pem) e chave privada (.key).", "Valida\u00e7\u00e3o", MessageBoxButtons.OK, MessageBoxIcon.Warning);
                        return false;
                    }
                }
            }
            else if (_currentStep == 3 && _cfg.CreateInitialManager)
            {
                if (_cfg.ManagerUsername.Length < 3)
                {
                    MessageBox.Show("O login do Gerente deve ter pelo menos 3 caracteres.", "Valida\u00e7\u00e3o", MessageBoxButtons.OK, MessageBoxIcon.Warning);
                    return false;
                }
                if (string.IsNullOrWhiteSpace(_cfg.ManagerName))
                {
                    MessageBox.Show("Informe o nome completo do Gerente.", "Valida\u00e7\u00e3o", MessageBoxButtons.OK, MessageBoxIcon.Warning);
                    return false;
                }
                if (_cfg.ManagerPassword.Length < 12)
                {
                    MessageBox.Show("A senha do Gerente deve ter no m\u00ednimo 12 caracteres.", "Valida\u00e7\u00e3o", MessageBoxButtons.OK, MessageBoxIcon.Warning);
                    return false;
                }
                if (_cfg.ManagerPassword != _txtMgrPassConfirm.Text)
                {
                    MessageBox.Show("A confirma\u00e7\u00e3o de senha n\u00e3o confere.", "Valida\u00e7\u00e3o", MessageBoxButtons.OK, MessageBoxIcon.Warning);
                    return false;
                }
                if (!Regex.IsMatch(_cfg.ManagerPin, "^\\d{6,12}$"))
                {
                    MessageBox.Show("O PIN deve conter entre 6 e 12 d\u00edgitos num\u00e9ricos.", "Valida\u00e7\u00e3o", MessageBoxButtons.OK, MessageBoxIcon.Warning);
                    return false;
                }
            }
            else if (_currentStep == 4)
            {
                if (!_cfg.ClientServerUrl.StartsWith("https://", StringComparison.OrdinalIgnoreCase) || _cfg.ClientServerUrl.Length <= 8)
                {
                    MessageBox.Show("Informe um endere\u00e7o HTTPS v\u00e1lido (ex.: https://192.168.1.10:4310).", "Valida\u00e7\u00e3o", MessageBoxButtons.OK, MessageBoxIcon.Warning);
                    return false;
                }
            }
            return true;
        }

        private void OnNextClick(object sender, EventArgs e)
        {
            if (_currentStep == 6)
            {
                if (_chkLaunchClient.Visible && _chkLaunchClient.Checked && _installResult != null && File.Exists(_installResult.ClientExePath))
                {
                    try { Process.Start(_installResult.ClientExePath); } catch { }
                }
                Close();
                return;
            }

            SyncConfigFromCurrentStep();
            if (!ValidateCurrentStep()) return;

            if (_currentStep == 0)
            {
                ShowStep(_cfg.IncludesServer ? 1 : 4);
            }
            else if (_currentStep == 1)
            {
                ShowStep(2);
            }
            else if (_currentStep == 2)
            {
                ShowStep(3);
            }
            else if (_currentStep == 3 || _currentStep == 4)
            {
                StartInstallation();
            }
        }

        private void OnBackClick(object sender, EventArgs e)
        {
            if (_currentStep == 4) ShowStep(0);
            else if (_currentStep > 0) ShowStep(_currentStep - 1);
        }

        private void StartInstallation()
        {
            _installing = true;
            _txtInstallLog.Clear();
            _progressBar.Value = 0;
            ShowStep(5);

            var worker = new Thread(delegate()
            {
                var res = InstallerEngine.Execute(
                    _cfg,
                    delegate(string line)
                    {
                        if (!IsDisposed)
                        {
                            BeginInvoke((Action)delegate { _txtInstallLog.AppendText(line + Environment.NewLine); });
                        }
                    },
                    delegate(int pct, string status)
                    {
                        if (!IsDisposed)
                        {
                            BeginInvoke((Action)delegate
                            {
                                _progressBar.Value = pct;
                                _lblProgressStatus.Text = status;
                            });
                        }
                    });

                if (!IsDisposed)
                {
                    BeginInvoke((Action)delegate { FinishInstallation(res); });
                }
            })
            {
                IsBackground = true
            };
            worker.Start();
        }

        private void FinishInstallation(InstallResult res)
        {
            _installing = false;
            _installResult = res;

            if (res.Success)
            {
                _lblFinishTitle.Text = "Fech\u00f4 ERP instalado com sucesso!";
                _lblFinishTitle.ForeColor = _accentGreen;

                var lines = new List<string>();
                lines.Add("Perfil instalado: " + _cfg.Mode);
                lines.Add("Pasta de instala\u00e7\u00e3o: " + _cfg.InstallDir);
                if (_cfg.IncludesServer)
                {
                    lines.Add("Endere\u00e7o HTTPS do servidor: " + res.ServerOrigin);
                    lines.Add("Servi\u00e7o do Windows: FechoERPServer (in\u00edcio autom\u00e1tico)");
                    lines.Add("Configura\u00e7\u00e3o e logs: " + _cfg.DataDir);
                    if (!string.IsNullOrEmpty(res.CaCertExportPath))
                    {
                        lines.Add("");
                        lines.Add("Para instalar em outros computadores (Somente Cliente):");
                        lines.Add("Copie o certificado CA localizado em:");
                        lines.Add("  " + res.CaCertExportPath);
                        lines.Add("e informe o endere\u00e7o " + res.ServerOrigin + " no instalador do cliente.");
                    }
                }
                if (_cfg.IncludesClient)
                {
                    lines.Add("Aplicativo Cliente: " + res.ClientExePath);
                }
                lines.Add("");
                lines.Add("Log completo salvo em: " + res.LogFilePath);
                _txtFinishSummary.Text = string.Join(Environment.NewLine, lines.ToArray());
                _chkLaunchClient.Visible = _cfg.IncludesClient && File.Exists(res.ClientExePath);
                _chkLaunchClient.Checked = _chkLaunchClient.Visible;
            }
            else
            {
                _lblFinishTitle.Text = "A instala\u00e7\u00e3o encontrou um erro";
                _lblFinishTitle.ForeColor = Color.Firebrick;
                _txtFinishSummary.Text =
                    "Motivo: " + res.ErrorMessage + Environment.NewLine + Environment.NewLine +
                    "Consulte o log detalhado em: " + res.LogFilePath;
                _chkLaunchClient.Visible = false;
            }

            ShowStep(6);
        }
    }
}

