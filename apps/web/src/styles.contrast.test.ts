import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { THEME_COLOR } from '@/lib/theme-color';

const read = (path: string) => readFileSync(resolve(__dirname, path), 'utf8');
const css = read('./styles.css');
const html = read('../index.html');
const manifest = JSON.parse(read('../public/manifest.json')) as {
  theme_color: string;
  icons: { src: string }[];
};

type Rgb = number[];

function oklchToRgb(l: number, c: number, h: number): Rgb {
  const a = c * Math.cos((h * Math.PI) / 180);
  const b = c * Math.sin((h * Math.PI) / 180);
  const L = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const M = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const S = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S,
    -1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S,
    -0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S,
  ].map((value) => {
    const v = Math.min(1, Math.max(0, value));
    return v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055;
  });
}

/** Colour tokens declared as `oklch(...)` in one theme block, following `var()` aliases. */
function tokens(selector: ':root' | '.dark') {
  const block = css.slice(css.indexOf(`\n${selector} {`));
  const body = block.slice(0, block.indexOf('\n}'));
  return (name: string): Rgb => {
    const value = body.match(new RegExp(`--${name}: ([^;]+);`))?.[1];
    const alias = value?.match(/^var\(--([\w-]+)\)$/)?.[1];
    if (alias) return tokens(selector)(alias);
    const parts = value?.match(/^oklch\(([\d.]+)(%?) ([\d.]+) ([\d.]+)\)$/);
    if (!parts) throw new Error(`--${name} of ${selector} is not an oklch colour`);
    return oklchToRgb(Number(parts[1]) / (parts[2] ? 100 : 1), Number(parts[3]), Number(parts[4]));
  };
}

const mix = (top: Rgb, bottom: Rgb, alpha: number) =>
  top.map((v, i) => v * alpha + bottom[i] * (1 - alpha));

function contrast(a: Rgb, b: Rgb) {
  const luminance = (rgb: Rgb) => {
    const [r, g, bl] = rgb.map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
}

const hex = (rgb: Rgb) =>
  `#${rgb
    .map((v) =>
      Math.round(v * 255)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;

describe.each([
  ['light', ':root'],
  ['dark', '.dark'],
] as const)('%s theme contrast', (theme, selector) => {
  const color = tokens(selector);
  const background = color('background');
  // The highlight under the playing row.
  const highlighted = mix(color('foreground'), background, 0.1);
  const surfaces = [background, color('muted'), color('surface'), highlighted];

  it('keeps green, red and grey text readable', () => {
    for (const surface of surfaces) {
      expect(contrast(color('primary'), surface)).toBeGreaterThanOrEqual(4.5);
      // Components dim grey text to 85%.
      expect(
        contrast(mix(color('muted-foreground'), surface, 0.85), surface),
      ).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrast(color('destructive'), background)).toBeGreaterThanOrEqual(4.5);
    const tint = mix(color('destructive-solid'), background, theme === 'dark' ? 0.2 : 0.1);
    expect(contrast(color('destructive'), tint)).toBeGreaterThanOrEqual(4.5);
  });

  it('keeps text on filled buttons readable', () => {
    for (const name of ['primary', 'destructive']) {
      expect(contrast(color(`${name}-foreground`), color(`${name}-solid`))).toBeGreaterThanOrEqual(
        4.5,
      );
    }
  });

  it('matches the browser chrome to the filled green', () => {
    expect(hex(color('primary-solid'))).toBe(THEME_COLOR[theme]);
    expect(html).toContain(`'${THEME_COLOR[theme]}'`);
  });
});

describe('installed app', () => {
  it('ships PNG icons that exist and uses a theme colour of the app', () => {
    const touchIcon = html.match(/rel="apple-touch-icon" href="\/([^"]+)"/)?.[1];
    for (const src of [touchIcon, ...manifest.icons.map((icon) => icon.src)]) {
      expect(src).toMatch(/\.png$/);
      expect(read(`../public/${src}`).length).toBeGreaterThan(0);
    }
    expect(manifest.theme_color).toBe(THEME_COLOR.dark);
  });
});
