import { githubUrl } from './links.ts';
import { getAppLinkUrl, websiteUrl } from './websiteUrls.ts';

export { githubUrl } from './links.ts';

export const homepageUrl = `${websiteUrl}/`;
export const getReleaseUrl = (version: string) => `${githubUrl}/releases/tag/v${version}`;
export const compareReleasesUrl = (fromVersion: string, toVersion: string) => `${githubUrl}/compare/v${fromVersion}...v${toVersion}`;
export const licensesUrl = getAppLinkUrl('licenses');
export const discussionsUrl = getAppLinkUrl('discussions');
// CloudCut help links are routed through the project website so destinations can move without changing app releases.
export const usageUrl = getAppLinkUrl('usage');
export const faqUrl = getAppLinkUrl('faq');
export const featureRequestUrl = getAppLinkUrl('feature-request');
export const publicBugReportUrl = getAppLinkUrl('bug-report');
export const troubleshootingUrl = getAppLinkUrl('troubleshooting');
export const exportedFileNameTemplateHelpUrl = getAppLinkUrl('file-name-template');
export const selectSegmentByExpressionHelpUrl = getAppLinkUrl('select-segments-by-expression');
export const editSegmentByExpressionHelpUrl = getAppLinkUrl('edit-segments-by-expression');
export const changeEnabledStreamsExpressionHelpUrl = getAppLinkUrl('select-tracks-by-expression');
