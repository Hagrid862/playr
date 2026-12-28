import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { fillSiteUrl } from '../site-url.plugin';

const file = (path: string) => readFileSync(resolve(__dirname, path));
const html = file('../index.html').toString();
const manifest = JSON.parse(file('../public/manifest.json').toString()) as {
  name: string;
  description: string;
};

const meta = (source: string, key: string) =>
  new DOMParser()
    .parseFromString(source, 'text/html')
    .querySelector(`meta[name="${key}"], meta[property="${key}"]`)
    ?.getAttribute('content');

describe('document metadata', () => {
  it('describes the app the same way to browsers, link previews and installs', () => {
    expect(manifest.description).toBeTruthy();
    expect(meta(html, 'description')).toBe(manifest.description);
    expect(meta(html, 'og:description')).toBe(manifest.description);
    expect(meta(html, 'og:title')).toBe(manifest.name);
  });

  it('ships a preview image of the declared size', () => {
    const png = file('../public/og-image.png');

    expect(meta(html, 'og:image')).toBe('%SITE_URL%/og-image.png');
    // Width and height open the IHDR chunk of a PNG.
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([
      Number(meta(html, 'og:image:width')),
      Number(meta(html, 'og:image:height')),
    ]);
  });

  it.each([
    ['https://music.example.com', 'https://music.example.com/og-image.png'],
    ['https://music.example.com/', 'https://music.example.com/og-image.png'],
    [undefined, '/og-image.png'],
  ])('addresses the preview image when the public address is %s', (siteUrl, image) => {
    expect(meta(fillSiteUrl(html, siteUrl), 'og:image')).toBe(image);
  });
});
