import { readdirSync, readFileSync, statSync } from 'fs';
import { join, posix, relative } from 'path';

import { DELETE_ACCOUNT_URL, PRIVACY_POLICY_URL, privacyPolicyUrl, SITE_BASE_URL } from '@/config';
import { HISTORY_RETENTION_DAYS } from '@/domain/history';

const root = join(__dirname, '..', '..');
const site = join(root, 'site');

/** Every page as a site-relative path, e.g. 'privacy/index.html'. */
function pages(dir = site): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return pages(full);
    return name.endsWith('.html') ? [relative(site, full).split('\\').join('/')] : [];
  });
}

const read = (page: string) => readFileSync(join(site, page), 'utf8');
const sectionIds = (html: string) => [...html.matchAll(/<section[^>]*\sid="([^"]+)"/g)].map((m) => m[1]);
const count = (haystack: string, needle: string) => haystack.split(needle).length - 1;
/** The contact address, taken from the policy so it is written only in site/. */
const CONTACT_EMAIL = read('privacy/index.html').match(/<span class="email">([^<]+@[^<]+)<\/span>/)?.[1] ?? '';

/** The language-switch link's target, resolved to a site-relative page. */
function switchTarget(page: string, lang: 'en' | 'el'): string | null {
  const m = read(page).match(new RegExp(`<a[^>]*\\shreflang="${lang}"[^>]*\\shref="([^"]+)"`));
  if (!m) return null;
  return posix.join(posix.dirname(page), m[1], 'index.html');
}

const ENGLISH = ['privacy/index.html', 'delete-account/index.html'];
const greekTwin = (page: string) => `el/${page}`;

/** Facts the policy must state, in each language (the code they come from is cited in the policy review). */
const PRIVACY_FACTS: Record<string, { en: string; el: string }> = {
  controller: { en: 'Ioannis Staras', el: 'Ioannis Staras' },
  localStorage: { en: 'on your phone', el: 'στο κινητό σου' },
  firestore: { en: 'Firestore', el: 'Firestore' },
  region: { en: 'eur3', el: 'eur3' },
  ownerOnly: { en: 'only you', el: 'μόνο εσύ' },
  signIn: { en: 'Sign in with Apple', el: 'Σύνδεση με Apple' },
  google: { en: 'Google', el: 'Google' },
  crashlytics: { en: 'Crashlytics', el: 'Crashlytics' },
  analytics: { en: 'Google Analytics for Firebase', el: 'Google Analytics for Firebase' },
  optIn: { en: 'off until you turn it on', el: 'είναι κλειστή μέχρι να την ανοίξεις' },
  neverContents: { en: 'never', el: 'ποτέ' },
  noAds: { en: 'no ads', el: 'καμία διαφήμιση' },
  retention: { en: `<strong>${HISTORY_RETENTION_DAYS} days</strong>`, el: `<strong>${HISTORY_RETENTION_DAYS} ημέρες</strong>` },
  inAppDeletion: { en: 'Delete account', el: 'Διαγραφή λογαριασμού' },
  alarms: { en: 'alarm', el: 'ξυπνητήρι' },
  effective: { en: 'datetime="2026-12-10"', el: 'datetime="2026-12-10"' },
};

const PRIVACY_SECTIONS = [
  'who',
  'data-on-device',
  'data-in-cloud',
  'sign-in',
  'diagnostics',
  'not-collected',
  'retention',
  'deletion',
  'children',
  'changes',
  'contact',
];

describe('site pages', () => {
  it('has every English page and its Greek twin', () => {
    const all = pages();
    for (const page of ENGLISH) {
      expect(all).toContain(page);
      expect(all).toContain(greekTwin(page));
    }
    // Every Greek page has an English original.
    for (const page of all.filter((p) => p.startsWith('el/'))) expect(all).toContain(page.slice(3));
  });

  it.each(ENGLISH)('%s and its Greek twin have the same sections, languages and switch links', (page) => {
    const en = read(page);
    const el = read(greekTwin(page));
    expect(sectionIds(en).length).toBeGreaterThan(0);
    expect(sectionIds(el)).toEqual(sectionIds(en));
    expect(en).toMatch(/<html lang="en"/);
    expect(el).toMatch(/<html lang="el"/);
    expect(switchTarget(page, 'el')).toBe(greekTwin(page));
    expect(switchTarget(greekTwin(page), 'en')).toBe(page);
  });

  it('the privacy policy has the agreed sections', () => {
    expect(sectionIds(read('privacy/index.html'))).toEqual(PRIVACY_SECTIONS);
  });

  it.each(Object.entries(PRIVACY_FACTS))('the privacy policy states %s in both languages', (_, phrase) => {
    expect(read('privacy/index.html')).toContain(phrase.en);
    expect(read('el/privacy/index.html')).toContain(phrase.el);
  });

  it('the deletion page gives the in-app steps and the email route in both languages', () => {
    const en = read('delete-account/index.html');
    const el = read('el/delete-account/index.html');
    for (const step of ['Settings', 'Account', 'Delete account']) expect(en).toContain(step);
    for (const step of ['Ρυθμίσεις', 'Λογαριασμός', 'Διαγραφή λογαριασμού']) expect(el).toContain(step);
    expect(en).toContain('stay on your phone');
    expect(el).toContain('μένουν στο κινητό σου');
  });

  it('offers the email route only for Google accounts and sends Apple accounts to the app', () => {
    // Apple sign-in asks for no email, so an emailed request cannot be matched to an Apple account.
    const pairs: [string, string[]][] = [
      ['delete-account/index.html', ['If you signed in with Google', 'If you signed in with Apple', 'does not delete your backup']],
      ['el/delete-account/index.html', ['Αν συνδέθηκες με Google', 'Αν συνδέθηκες με Apple', 'το αντίγραφο ασφαλείας σου δεν διαγράφεται']],
      ['privacy/index.html', ['signed in with Google', 'signed in with Apple', 'does not delete your backup']],
      ['el/privacy/index.html', ['συνδέθηκες με Google', 'συνδέθηκες με Apple', 'το αντίγραφο ασφαλείας σου δεν διαγράφεται']],
    ];
    for (const [page, phrases] of pairs) for (const phrase of phrases) expect(read(page)).toContain(phrase);
    expect(read('delete-account/index.html')).not.toContain('Google or Apple account');
  });

  it.each([...ENGLISH, ...ENGLISH.map(greekTwin)])('%s shows the contact email exactly once', (page) => {
    expect(count(read(page), CONTACT_EMAIL)).toBe(1);
  });

  it('the index (the store support URL) links to the contact section in both languages', () => {
    const index = read('index.html');
    for (const href of ['privacy/#contact', 'el/privacy/#contact']) expect(index).toContain(`href="${href}"`);
    expect(sectionIds(read('privacy/index.html'))).toContain('contact');
    expect(sectionIds(read('el/privacy/index.html'))).toContain('contact');
    expect(count(index, CONTACT_EMAIL)).toBe(0);
  });

  it('no page links to a placeholder or links to a missing stylesheet', () => {
    for (const page of pages()) {
      const html = read(page);
      expect(html).not.toContain('example.invalid');
      const css = html.match(/<link rel="stylesheet" href="([^"]+)"/)?.[1];
      expect(css && posix.join(posix.dirname(page), css)).toBe('style.css');
    }
  });

  it('the contact email lives only in the site, not in the app code', () => {
    const files = (dir: string): string[] =>
      readdirSync(dir).flatMap((name) => {
        const full = join(dir, name);
        return statSync(full).isDirectory() ? files(full) : [full];
      });
    const offenders = files(join(root, 'src')).filter((f) => readFileSync(f, 'utf8').includes(CONTACT_EMAIL));
    expect(CONTACT_EMAIL).toMatch(/^[^@\s]+@[^@\s]+\.[a-z]+$/);
    expect(offenders).toEqual([]);
  });
});

describe('site URLs', () => {
  it('builds the policy and deletion URLs from one base', () => {
    expect(SITE_BASE_URL).toBe('https://johnstarasp.github.io/admoneo/');
    expect(PRIVACY_POLICY_URL).toBe(`${SITE_BASE_URL}privacy/`);
    expect(DELETE_ACCOUNT_URL).toBe(`${SITE_BASE_URL}delete-account/`);
  });

  it('picks the policy in the app language', () => {
    expect(privacyPolicyUrl('en')).toBe(PRIVACY_POLICY_URL);
    expect(privacyPolicyUrl('el')).toBe(`${SITE_BASE_URL}el/privacy/`);
  });
});
