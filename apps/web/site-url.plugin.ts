import type { Plugin } from 'vite';

/** Fills `%SITE_URL%`; without a public address the path stays relative to the site. */
export function fillSiteUrl(html: string, siteUrl = ''): string {
  return html.replaceAll('%SITE_URL%', siteUrl.replace(/\/+$/, ''));
}

/** Link previews need an absolute image address, known only to the deployment (`VITE_WEB_URL`). */
export function siteUrlPlugin(): Plugin {
  let siteUrl: string | undefined;
  return {
    name: 'playr-site-url',
    configResolved(config) {
      siteUrl = config.env.VITE_WEB_URL;
    },
    transformIndexHtml: (html) => fillSiteUrl(html, siteUrl),
  };
}
