using System;

namespace FechoERP.Installer
{
    public enum InstallMode
    {
        ServerAndClient = 0,
        ServerOnly = 1,
        ClientOnly = 2
    }

    public enum PostgresMode
    {
        DownloadAndInstall = 0,
        UseExisting = 1
    }

    public enum TlsMode
    {
        AutoGenerate = 0,
        ImportCustomPem = 1
    }

    public class InstallConfig
    {
        public InstallMode Mode { get; set; }
        public string InstallDir { get; set; }
        public string DataDir { get; set; }
        public bool CreateDesktopShortcut { get; set; }
        public bool CreateStartMenuShortcut { get; set; }

        // PostgreSQL
        public PostgresMode PgMode { get; set; }
        public string PgDownloadUrl { get; set; }
        public string PgInstallDir { get; set; }
        public string PgHost { get; set; }
        public int PgPort { get; set; }
        public string PgAdminUser { get; set; }
        public string PgAdminPassword { get; set; }
        public string PgDatabase { get; set; }

        // Server Network & TLS
        public string ServerHostName { get; set; }
        public int ServerPort { get; set; }
        public string BindIp { get; set; }
        public bool ConfigureFirewall { get; set; }
        public TlsMode CertificateMode { get; set; }
        public string CustomCertPath { get; set; }
        public string CustomKeyPath { get; set; }
        public bool ExportCaToDesktop { get; set; }

        // Initial Manager
        public bool CreateInitialManager { get; set; }
        public string ManagerUsername { get; set; }
        public string ManagerName { get; set; }
        public string ManagerPassword { get; set; }
        public string ManagerPin { get; set; }

        // Client-only settings
        public string ClientServerUrl { get; set; }
        public string ClientCaCertPath { get; set; }

        // Runtime / dev override
        public string ExternalPayloadPath { get; set; }

        public bool IncludesServer
        {
            get { return Mode == InstallMode.ServerAndClient || Mode == InstallMode.ServerOnly; }
        }

        public bool IncludesClient
        {
            get { return Mode == InstallMode.ServerAndClient || Mode == InstallMode.ClientOnly; }
        }

        public string ComputedServerOrigin
        {
            get
            {
                if (Mode == InstallMode.ClientOnly)
                {
                    return (ClientServerUrl ?? "").Trim().TrimEnd('/');
                }
                string host = string.IsNullOrWhiteSpace(ServerHostName) ? "localhost" : ServerHostName.Trim();
                if (ServerPort == 443)
                {
                    return "https://" + host;
                }
                return "https://" + host + ":" + ServerPort;
            }
        }

        public static InstallConfig CreateDefault()
        {
            return new InstallConfig
            {
                Mode = InstallMode.ServerAndClient,
                InstallDir = @"C:\Program Files\Fecho ERP",
                DataDir = @"C:\ProgramData\FechoERP",
                CreateDesktopShortcut = true,
                CreateStartMenuShortcut = true,

                PgMode = PostgresMode.DownloadAndInstall,
                PgDownloadUrl = "https://get.enterprisedb.com/postgresql/postgresql-16.8-1-windows-x64.exe",
                PgInstallDir = @"C:\Program Files\PostgreSQL\16",
                PgHost = "127.0.0.1",
                PgPort = 5432,
                PgAdminUser = "postgres",
                PgAdminPassword = "",
                PgDatabase = "fecho",

                ServerHostName = Environment.MachineName.ToLowerInvariant(),
                ServerPort = 4310,
                BindIp = "0.0.0.0",
                ConfigureFirewall = true,
                CertificateMode = TlsMode.AutoGenerate,
                CustomCertPath = "",
                CustomKeyPath = "",
                ExportCaToDesktop = true,

                CreateInitialManager = true,
                ManagerUsername = "gerente",
                ManagerName = "Gerente da Loja",
                ManagerPassword = "",
                ManagerPin = "",

                ClientServerUrl = "https://",
                ClientCaCertPath = ""
            };
        }
    }
}

