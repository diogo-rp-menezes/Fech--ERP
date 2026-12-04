const { FusesPlugin } = require('@electron-forge/plugin-fuses');
const { FuseVersion, FuseV1Options } = require('@electron/fuses');
module.exports = {
  packagerConfig: {
    name: 'Fecho ERP', executableName: 'Fecho ERP', appBundleId: 'br.com.fecho.erp', asar: true,
    ignore: [/^\/(src|tests|scripts|out|\.validation)(\/|$)/, /^\/node_modules\/\.pnpm(\/|$)/, /^\/tsconfig/, /^\/pnpm-/, /^\/forge\.config/]
  },
  makers: [
    { name: '@electron-forge/maker-squirrel', config: { name: 'FechoERP', setupExe: 'FechoERP-Setup.exe', noMsi: true } },
    { name: '@electron-forge/maker-zip', platforms: ['win32','linux','darwin'] }
  ],
  plugins: [new FusesPlugin({
    version: FuseVersion.V1,
    [FuseV1Options.RunAsNode]: false,
    [FuseV1Options.EnableCookieEncryption]: true,
    [FuseV1Options.EnableNodeOptionsEnvironmentVariable]: false,
    [FuseV1Options.EnableNodeCliInspectArguments]: false,
    [FuseV1Options.EnableEmbeddedAsarIntegrityValidation]: true,
    [FuseV1Options.OnlyLoadAppFromAsar]: true
  })]
};
