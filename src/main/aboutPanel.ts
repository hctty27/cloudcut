import type { AboutPanelOptionsOptions } from 'electron';
// eslint-disable-next-line import-js/no-extraneous-dependencies
import { app } from 'electron';
import { t } from 'i18next';

import { appName, copyrightYear } from './common.js';
import { isLinux } from './util.js';
import isStoreBuild from './isStoreBuild.js';
import { githubUrl, homepageUrl } from '../common/constants.js';


export function getAboutPanelOptions() {
  const appVersion = app.getVersion();

  const aboutPanelLines = [
    isStoreBuild ? homepageUrl : githubUrl,
    '',
    `${t('Copyright')} © 2016-${copyrightYear} Mikael Finstad (original LosslessCut).`,
    `CloudCut modifications © ${copyrightYear} hctty27.`,
  ];

  const aboutPanelOptions: AboutPanelOptionsOptions = {
    applicationName: appName,
    copyright: aboutPanelLines.join('\n'),
    version: '',
  };

  if (isLinux) {
    aboutPanelOptions.applicationVersion = appVersion;
  } else if (isStoreBuild) {
    aboutPanelOptions.applicationVersion = t('{{appStoreType}} edition, based on CloudCut v{{appVersion}}', { appStoreType: process.windowsStore ? 'Microsoft Store' : 'App Store', appVersion });
  }

  return aboutPanelOptions;
}
