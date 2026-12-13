// Renders every brand asset (app icons, splash, favicon, notification icon, assets/brand/*.svg) from one geometry.
// Dev-time only. Usage: node scripts/brand/render-brand.mts   (needs Google Chrome for SVG -> PNG)
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import * as g from '../../src/components/launch/geometry.ts';
import { brand } from '../../src/theme/palette.ts';

const ROOT = join(import.meta.dirname, '..', '..');
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

type Look = { bg: string; ink: string; card: string };
const LIGHT: Look = { bg: brand.cream, ink: brand.ink, card: brand.peri };
const DARK: Look = { bg: brand.darkTile, ink: brand.darkInk, card: brand.darkCard };

const ears = (fill: string) =>
  `<g fill="${fill}" stroke="${fill}" stroke-width="${g.EAR_ROUND}" stroke-linejoin="round">${g.EARS.map((d) => `<path d="${d}"/>`).join('')}</g>`;
const head = (fill: string) => `<ellipse cx="${g.HEAD.cx}" cy="${g.HEAD.cy}" rx="${g.HEAD.rx}" ry="${g.HEAD.ry}" fill="${fill}"/>`;
const eyes = (pupil: string) =>
  g.EYE_XS.map(
    (cx, i) =>
      `<ellipse cx="${cx}" cy="${g.EYE_LINE_Y}" rx="${g.EYE.rx}" ry="${g.EYE.ry}" fill="${i === 0 ? brand.peri : brand.amber}"/>` +
      `<ellipse cx="${cx}" cy="${g.EYE_LINE_Y}" rx="${g.PUPIL.rx}" ry="${g.PUPIL.ry}" fill="${pupil}"/>`,
  ).join('');
const nose = `<path d="${g.NOSE}" fill="${brand.amber}" stroke="${brand.amber}" stroke-width="${g.NOSE_ROUND}" stroke-linejoin="round"/>`;
const paws = (fill: string) =>
  g.PAWS.map((p) => `<ellipse cx="${p.cx}" cy="${p.cy}" rx="${g.PAW.rx}" ry="${g.PAW.ry}" fill="${fill}"/>`).join('');
const rect = (x: number, y: number, w: number, h: number, r: number, fill: string) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"/>`;
const tick = (d: string, w: number, stroke: string) =>
  `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;

/** Full artwork, in artwork space. */
const full = (l: Look) => {
  const c = g.FULL_CARD;
  const rows = g.FULL_ROWS.map(
    (r) =>
      rect(r.box.x, r.box.y, g.FULL_BOX.size, g.FULL_BOX.size, g.FULL_BOX.r, r.checked ? brand.amber : brand.cream) +
      (r.checked ? tick(g.FULL_TICK, g.FULL_TICK_WIDTH, l.ink) : '') +
      rect(r.line.x, r.line.y, r.line.width, g.FULL_LINE.height, g.FULL_LINE.r, brand.cream),
  ).join('');
  return ears(l.ink) + head(l.ink) + eyes(l.ink) + nose + rect(c.x, c.y, c.width, c.height, c.r, l.card) + paws(l.ink) + rows;
};

/** One-colour glyph: eyes cut from the head, the card an outline with gaps around the paws. */
const glyph = (fill: string) => {
  const c = g.FULL_CARD;
  const cut = (body: string, id: string) =>
    `<mask id="${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="1024" height="1024"><rect width="1024" height="1024" fill="#fff"/>${body}</mask>`;
  const eyeHoles = g.EYE_XS.map((cx) => `<ellipse cx="${cx}" cy="${g.EYE_LINE_Y}" rx="${g.EYE.rx}" ry="${g.EYE.ry}" fill="#000"/>`).join('');
  const cardHole =
    rect(c.x + 30, c.y + 30, c.width - 60, c.height - 60, 30, '#000') +
    g.PAWS.map((p) => `<ellipse cx="${p.cx}" cy="${p.cy}" rx="${g.PAW.rx + 18}" ry="${g.PAW.ry + 18}" fill="#000"/>`).join('');
  const rows = g.FULL_ROWS.map(
    (r) =>
      rect(r.box.x, r.box.y, g.FULL_BOX.size, g.FULL_BOX.size, g.FULL_BOX.r, fill) +
      rect(r.line.x, r.line.y, r.line.width, g.FULL_LINE.height, g.FULL_LINE.r, fill),
  ).join('');
  const pupils = g.EYE_XS.map((cx) => `<ellipse cx="${cx}" cy="${g.EYE_LINE_Y}" rx="${g.PUPIL.rx}" ry="${g.PUPIL.ry}" fill="${fill}"/>`).join('');
  return (
    `<defs>${cut(eyeHoles, 'eyes')}${cut(cardHole, 'card')}</defs>` +
    `<g mask="url(#eyes)">${ears(fill)}${head(fill)}</g>` +
    `<g mask="url(#card)">${rect(c.x, c.y, c.width, c.height, c.r, fill)}</g>` +
    pupils + paws(fill) + rows
  );
};

/** Compact mark on a rounded tile (in-app mark, splash, favicon). `peeking`: the cat asleep (head low, eyes closed), the box empty. */
const mark = (l: Look, peeking = false) => {
  const c = g.MARK_CARD;
  const b = g.MARK_BOX;
  const ln = g.MARK_LINE;
  const drop = peeking ? g.RISE_DROP : 0;
  return (
    `<defs><clipPath id="tile"><rect width="1024" height="1024" rx="${g.TILE_RADIUS}"/></clipPath></defs>` +
    `<g clip-path="url(#tile)">${rect(0, 0, 1024, 1024, g.TILE_RADIUS, l.bg)}<g transform="${g.MARK_PLACE}">` +
    `<g transform="translate(0 ${drop})">${ears(l.ink)}${head(l.ink)}${nose}` +
    `<g transform="translate(0 ${g.EYE_LINE_Y}) scale(1 ${peeking ? g.EYES_CLOSED : 1}) translate(0 -${g.EYE_LINE_Y})">${eyes(l.ink)}</g></g>` +
    rect(c.x, c.y, c.width, c.height, c.r, l.card) + paws(l.ink) +
    rect(b.x, b.y, b.size, b.size, b.r, brand.amber) +
    (peeking ? '' : tick(g.MARK_TICK, g.MARK_TICK_WIDTH, l.ink)) +
    rect(ln.x, ln.y, ln.width, ln.height, ln.r, brand.cream) +
    `</g></g>`
  );
};

/** Android status-bar glyph: a white head with eye holes above a bar. */
const notification =
  `<defs><mask id="n" maskUnits="userSpaceOnUse" x="0" y="0" width="1024" height="1024"><rect width="1024" height="1024" fill="#fff"/>` +
  `<ellipse cx="432" cy="470" rx="38" ry="28" fill="#000"/><ellipse cx="592" cy="470" rx="38" ry="28" fill="#000"/></mask></defs>` +
  `<g transform="translate(512 512) scale(1.2) translate(-512 -480)"><g mask="url(#n)">${ears('#fff')}` +
  `<ellipse cx="512" cy="470" rx="236" ry="180" fill="#fff"/></g>${rect(190, 690, 644, 110, 55, '#fff')}</g>`;

const svg = (body: string, bg?: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">${bg ? `<rect width="1024" height="1024" fill="${bg}"/>` : ''}${body}</svg>\n`;
const placed = (body: string, place = g.FULL_PLACE) => `<g transform="${place}">${body}</g>`;
const scaled = (body: string, s: number) => `<g transform="translate(512 512) scale(${s}) translate(-512 -521)">${body}</g>`;

const SVGS: Record<string, string> = {
  'assets/brand/logo.svg': svg(placed(full(LIGHT)), brand.cream),
  'assets/brand/logo-dark.svg': svg(placed(full(DARK)), brand.darkTile),
  'assets/brand/logo-glyph.svg': svg(placed(glyph('#FFFFFF'))),
  'assets/brand/logo-mark.svg': svg(mark(LIGHT)),
  'assets/brand/notification-icon.svg': svg(notification),
};

/** [output, svg, size] */
const PNGS: [string, string, number][] = [
  ['assets/images/icon.png', SVGS['assets/brand/logo.svg'], 1024],
  ['assets/images/splash-icon.png', svg(mark(LIGHT, true)), 1024],
  ['assets/images/splash-icon-dark.png', svg(mark(DARK, true)), 1024],
  ['assets/images/android-icon-foreground.png', svg(scaled(full(LIGHT), 0.74)), 1024],
  ['assets/images/android-icon-background.png', svg('', brand.cream), 1024],
  ['assets/images/android-icon-monochrome.png', svg(scaled(glyph('#FFFFFF'), 0.74)), 1024],
  ['assets/images/notification-icon.png', SVGS['assets/brand/notification-icon.svg'], 96],
  ['assets/images/favicon.png', SVGS['assets/brand/logo-mark.svg'], 48],
  ['assets/expo.icon/Assets/art-light.png', svg(placed(full(LIGHT))), 1024],
  ['assets/expo.icon/Assets/art-dark.png', svg(placed(full(DARK))), 1024],
  ['assets/expo.icon/Assets/art-glyph.png', SVGS['assets/brand/logo-glyph.svg'], 1024],
];

const srgb = (hex: string) =>
  `srgb:${[1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255).toFixed(5)).join(',')},1.00000`;
// Icon Composer writes a layer's default as a specialisation without an appearance (a base "hidden" drops the layer).
const layer = (name: string, shownIn: 'light' | 'dark' | 'tinted') => ({
  'image-name': `${name}.png`,
  name,
  'hidden-specializations': [
    { value: shownIn !== 'light' },
    ...(['dark', 'tinted'] as const).map((appearance) => ({ appearance, value: appearance !== shownIn })),
  ],
});
const ICON_JSON = {
  'fill-specializations': [{ value: { solid: srgb(brand.cream) } }, { appearance: 'dark', value: { solid: srgb(brand.darkTile) } }],
  groups: [
    {
      layers: [layer('art-glyph', 'tinted'), layer('art-dark', 'dark'), layer('art-light', 'light')],
      shadow: { kind: 'neutral', opacity: 0.3 },
      translucency: { enabled: false, value: 0.5 },
    },
  ],
  'supported-platforms': { circles: ['watchOS'], squares: 'shared' },
};

mkdirSync(join(ROOT, 'assets/expo.icon/Assets'), { recursive: true });
for (const [file, body] of Object.entries(SVGS)) writeFileSync(join(ROOT, file), body);
writeFileSync(join(ROOT, 'assets/expo.icon/icon.json'), JSON.stringify(ICON_JSON, null, 2) + '\n');

const tmp = mkdtempSync(join(tmpdir(), 'brand-'));
try {
  for (const [file, body, size] of PNGS) {
    const html = join(tmp, 'page.html');
    writeFileSync(join(tmp, 'art.svg'), body);
    writeFileSync(html, '<html><body style="margin:0;background:transparent"><img src="art.svg" width="1024" height="1024" style="display:block"></body></html>');
    execFileSync(CHROME, [
      '--headless=new', '--disable-gpu', '--hide-scrollbars', '--allow-file-access-from-files',
      '--force-device-scale-factor=1', '--default-background-color=00000000',
      '--window-size=1024,1024', `--screenshot=${join(ROOT, file)}`, `file://${html}`,
    ], { stdio: 'ignore', timeout: 60_000 });
    // Chrome has a minimum window size: render at 1024, then downscale small outputs.
    if (size !== 1024) execFileSync('sips', ['-z', String(size), String(size), join(ROOT, file)], { stdio: 'ignore' });
    console.log(`${file} (${size})`);
  }
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
