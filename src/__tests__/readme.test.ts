import { existsSync, readFileSync } from 'fs';
import { dirname, join } from 'path';

import { DELETE_ACCOUNT_URL, PRIVACY_POLICY_URL } from '@/config';

const root = join(__dirname, '..', '..');
const readme = readFileSync(join(root, 'README.md'), 'utf8');

/** Targets of Markdown links/images `[x](target)` and HTML `src="…"` / `href="…"` attributes. */
function targets(markdown: string): string[] {
  const md = [...markdown.matchAll(/\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)].map((m) => m[1]);
  const html = [...markdown.matchAll(/\s(?:src|href)="([^"]+)"/g)].map((m) => m[1]);
  return [...md, ...html];
}

const isExternal = (target: string) => /^(https?:|mailto:)/.test(target);
/** A relative target as a repo path: no `#anchor` or `?query`, URL-decoded. */
const toPath = (target: string) => decodeURIComponent(target.replace(/[#?].*$/, ''));

describe('README', () => {
  const all = targets(readme);
  const relativeTargets = all.filter((t) => !isExternal(t) && !t.startsWith('#'));

  it('replaces the Expo template', () => {
    expect(readme).toMatch(/^# Admoneo/m);
    expect(readme).not.toMatch(/create-expo-app|Welcome to your Expo app/);
  });

  it('has relative links and images', () => {
    expect(relativeTargets.length).toBeGreaterThan(0);
  });

  it.each(relativeTargets.map((t) => [t]))('links to an existing path: %s', (target) => {
    expect(existsSync(join(root, toPath(target)))).toBe(true);
  });

  it('shows screenshots from docs/screenshots', () => {
    const images = relativeTargets.filter((t) => /\.png$/i.test(t));
    expect(images.length).toBeGreaterThanOrEqual(4);
    for (const image of images) expect(dirname(toPath(image))).toBe('docs/screenshots');
  });

  it('links the published privacy policy and account deletion pages', () => {
    expect(all).toContain(PRIVACY_POLICY_URL);
    expect(all).toContain(DELETE_ACCOUNT_URL);
  });
});
