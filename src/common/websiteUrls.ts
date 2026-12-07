// Links from CloudCut to its planned website and project resources.
import { githubUrl } from './links.ts';

export const websiteUrl = 'https://cloudcut.hcsi.cc';

export const appLinkTargets = {
  usage: '/docs/getting-started',
  faq: '/docs/faq',
  troubleshooting: '/docs/troubleshooting',
  'file-name-template': '/docs/file-name-template',
  'select-segments-by-expression': '/docs/expressions#select-segments-by-expression',
  'edit-segments-by-expression': '/docs/expressions#edit-segments-by-expression',
  'select-tracks-by-expression': '/docs/expressions#select-tracks-by-expression',
  'privacy-policy': '/privacy-policy',
  licenses: `${githubUrl}/releases/latest/download/licenses.txt`,
  'latest-release': 'https://api.github.com/repos/hctty27/cloudcut/releases/latest',
  discussions: `${githubUrl}/discussions`,
  'bug-report': `${githubUrl}/issues`,
  'feature-request': `${githubUrl}/issues/new`,
} as const;

export type AppLinkName = keyof typeof appLinkTargets;

export const appLinkPrefix = '/go/';

export const getAppLinkUrl = (name: AppLinkName) => `${websiteUrl}${appLinkPrefix}${name}`;
