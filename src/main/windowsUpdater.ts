// eslint-disable-next-line import-js/no-extraneous-dependencies
import { app, dialog } from 'electron';
import { join } from 'node:path';
import { execa } from 'execa';
import electronUpdater from 'electron-updater';
import { t } from 'i18next';
import { isMatchingSigner, newerStableVersion } from './updatePolicy.js';
import { releaseTagPrefix } from '../common/constants.js';

import { hasDisabledNetworking } from './networking.js';
import logger from './logger.js';

let busy = false;

async function signerThumbprint(path: string) {
  const powershell = join(process.env['SystemRoot'] ?? String.raw`C:\Windows`, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const { stdout } = await execa(powershell, ['-NoProfile', '-NonInteractive', '-Command', "$s = Get-AuthenticodeSignature -LiteralPath $env:CLOUDCUT_SIGNATURE_PATH; if ($s.Status -ne 'Valid' -or !$s.SignerCertificate) { exit 1 }; $s.SignerCertificate.Thumbprint"], {
    env: { CLOUDCUT_SIGNATURE_PATH: path },
    timeout: 30_000,
    windowsHide: true,
  });
  const thumbprint = stdout.trim().toUpperCase();
  if (!/^[A-F0-9]{40}$/.test(thumbprint)) throw new Error('Invalid signing certificate.');
  return thumbprint;
}

// Manual consent for downloading and restarting. Unsigned builds always use the browser.
export async function offerWindowsUpdate(version: string, canRestart: () => boolean): Promise<boolean> {
  if (hasDisabledNetworking()) return true;
  if (process.platform !== 'win32' || !app.isPackaged || process.env['PORTABLE_EXECUTABLE_FILE'] || process.env['PORTABLE_EXECUTABLE_DIR']) return false;
  if (busy) return true;
  busy = true;
  try {
    const signer = await signerThumbprint(process.execPath).catch(() => undefined);
    if (!signer) return false;
    const { NsisUpdater } = electronUpdater;
    const updater = new NsisUpdater({ provider: 'github', owner: 'hctty27', repo: 'cloudcut', private: false, tagNamePrefix: releaseTagPrefix });
    updater.autoDownload = false;
    updater.autoInstallOnAppQuit = false;
    updater.allowPrerelease = false;
    updater.allowDowngrade = false;
    updater.disableWebInstaller = true;
    updater.on('error', (error) => logger.warn('Windows updater error', error.message));
    updater.verifyUpdateCodeSignature = async (_publisher, path) => (
      isMatchingSigner(signer, await signerThumbprint(path).catch(() => undefined)) ? null : 'Update certificate does not match the installed application.'
    );

    const checked = await updater.checkForUpdates();
    if (!checked || newerStableVersion(app.getVersion(), checked.updateInfo.version) !== version) return false;
    const choice = await dialog.showMessageBox({
      type: 'question',
      buttons: [t('Download {{version}}', { version }), t('Cancel')],
      defaultId: 1,
      cancelId: 1,
      message: t('Download CloudCut update?'),
      detail: t('The installer will be verified before installation.'),
    });
    if (choice.response !== 0 || hasDisabledNetworking()) return true;
    const [installer] = await updater.downloadUpdate();
    if (!installer || !isMatchingSigner(signer, await signerThumbprint(installer))) throw new Error('Update signature verification failed.');
    const install = await dialog.showMessageBox({
      type: 'question',
      buttons: [t('Install update and restart'), t('Cancel')],
      defaultId: 1,
      cancelId: 1,
      message: t('CloudCut update is ready'),
      detail: t('Save your current project and finish any running tasks before restarting.'),
    });
    if (install.response !== 0 || hasDisabledNetworking()) return true;
    if (!isMatchingSigner(signer, await signerThumbprint(installer))) throw new Error('Update signature verification failed.');
    if (!canRestart()) {
      await dialog.showMessageBox({ type: 'warning', message: t('Close the current project and finish cloud transfers before installing the update.') });
      return true;
    }
    updater.quitAndInstall(false, true);
    return true;
  } catch {
    await dialog.showMessageBox({ type: 'error', message: t('CloudCut update failed'), detail: t('No automatic installation was performed. You can download the release manually.') });
    return false;
  } finally {
    busy = false;
  }
}
