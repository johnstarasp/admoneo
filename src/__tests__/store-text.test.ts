import { readFileSync } from 'fs';
import { join } from 'path';

import { DELETE_ACCOUNT_URL, privacyPolicyUrl, SITE_BASE_URL } from '@/config';

const root = join(__dirname, '..', '..');
const store = join(root, 'store');
const LANGUAGES = ['en', 'el'] as const;

const read = (file: string) => readFileSync(join(store, file), 'utf8');

/**
 * The listing fields: the block between the first two `---` lines, as `key: value` lines.
 * `key: |` starts a multi-line value whose lines are indented two spaces (blank lines allowed).
 */
function fields(file: string): Record<string, string> {
  const lines = read(file).split('\n');
  const start = lines.indexOf('---');
  const end = lines.indexOf('---', start + 1);
  if (start < 0 || end < 0) throw new Error(`${file}: no --- field block`);
  const out: Record<string, string> = {};
  let block: string | null = null;
  for (const line of lines.slice(start + 1, end)) {
    const m = line.match(/^([a-z_]+):(?: (.*))?$/);
    if (m) {
      block = m[2] === '|' ? m[1] : null;
      out[m[1]] = block ? '' : (m[2] ?? '').trim();
    } else if (block !== null && (line === '' || line.startsWith('  '))) {
      out[block] += (out[block] ? '\n' : '') + line.slice(2);
    } else {
      throw new Error(`${file}: unexpected line "${line}"`);
    }
  }
  for (const key of Object.keys(out)) out[key] = out[key].trim();
  return out;
}

/** Characters as the stores count them (code points, so Greek and emoji-free text count as typed). */
const length = (text: string) => [...text].length;

const APP_STORE_LIMITS: Record<string, number> = {
  name: 30,
  subtitle: 30,
  promotional_text: 170,
  description: 4000,
  keywords: 100,
};
const GOOGLE_PLAY_LIMITS: Record<string, number> = {
  title: 30,
  short_description: 80,
  full_description: 4000,
};

/** An email address anywhere in the text: the contact address lives only in site/. */
const EMAIL = /[^\s@<>()]+@[^\s@<>()]+\.[a-z]{2,}/i;

describe.each([
  ['app-store.md', APP_STORE_LIMITS],
  ['google-play.md', GOOGLE_PLAY_LIMITS],
])('store/<lang>/%s', (file, limits) => {
  const byLang = Object.fromEntries(LANGUAGES.map((lang) => [lang, fields(`${lang}/${file}`)]));

  it('has the same fields in English and Greek', () => {
    expect(Object.keys(byLang.el).sort()).toEqual(Object.keys(byLang.en).sort());
  });

  it.each(LANGUAGES)('%s: every limited field is present', (lang) => {
    for (const key of Object.keys(limits)) expect(byLang[lang]).toHaveProperty(key);
  });

  it.each(LANGUAGES)('%s: no field is empty', (lang) => {
    for (const [key, value] of Object.entries(byLang[lang])) expect([key, value.length > 0]).toEqual([key, true]);
  });

  it.each(LANGUAGES)('%s: every field fits its store limit', (lang) => {
    for (const [key, max] of Object.entries(limits)) {
      expect([key, length(byLang[lang][key]) <= max]).toEqual([key, true]);
    }
  });

  // The store name is "Pawke: <what it does>": Apple has "Pawke" alone reserved by another developer.
  it.each(LANGUAGES)('%s: the store name starts with the app name, Pawke', (lang) => {
    expect(byLang[lang].name ?? byLang[lang].title).toMatch(/^Pawke: \S/);
  });

  it.each(LANGUAGES)('%s: holds no email address', (lang) => {
    expect(read(`${lang}/${file}`)).not.toMatch(EMAIL);
  });
});

describe('App Store fields', () => {
  it.each(LANGUAGES)('%s: keywords are comma-separated without spaces or repeats', (lang) => {
    const keywords = fields(`${lang}/app-store.md`).keywords;
    expect(keywords).not.toMatch(/,\s|\s,/);
    const list = keywords.split(',');
    expect(list.every((k) => k.length > 0)).toBe(true);
    expect(new Set(list.map((k) => k.toLowerCase())).size).toBe(list.length);
  });

  it.each(LANGUAGES)('%s: links the site and the privacy policy in its language', (lang) => {
    const f = fields(`${lang}/app-store.md`);
    expect(f.support_url).toBe(SITE_BASE_URL);
    expect(f.privacy_url).toBe(privacyPolicyUrl(lang));
  });
});

describe('store/privacy-answers.md', () => {
  const answers = read('privacy-answers.md');

  it('points to the published policy and the deletion page', () => {
    expect(answers).toContain(privacyPolicyUrl('en'));
    expect(answers).toContain(DELETE_ACCOUNT_URL);
  });

  it('declares no tracking and covers both stores', () => {
    expect(answers).toMatch(/Used to track you: \*\*No\*\*/);
    expect(answers).toContain('## Apple App Privacy');
    expect(answers).toContain('## Google Play Data safety');
  });

  it('holds no email address', () => {
    expect(answers).not.toMatch(EMAIL);
  });
});

