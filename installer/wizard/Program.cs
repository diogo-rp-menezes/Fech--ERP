using System;
using System.Windows.Forms;

namespace FechoERP.Installer
{
    internal static class Program
    {
        [STAThread]
        private static void Main(string[] args)
        {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);

            string externalPayload = null;
            for (int i = 0; i < args.Length; i++)
            {
                if (string.Equals(args[i], "--payload", StringComparison.OrdinalIgnoreCase) && i + 1 < args.Length)
                {
                    externalPayload = args[i + 1];
                    i++;
                }
            }

            var config = InstallConfig.CreateDefault();
            config.ExternalPayloadPath = externalPayload;

            Application.Run(new WizardForm(config));
        }
    }
}

