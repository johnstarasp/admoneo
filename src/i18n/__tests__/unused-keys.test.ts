import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';

import en from '../locales/en.json';

type Tree = { [key: string]: string | Tree };

const SRC = join(__dirname, '..', '..');

/**
 * Keys built at runtime from a prefix (e.g. t(`home.alertKind.${mode}`)). Keep this list exact:
 * a key under one of these prefixes is assumed used.
 */
const DYNAMIC_PREFIXES = [
  'categories.defaults.', // `categories.defaults.${defaultKey}`
  'categories.colors.', // `categories.colors.${token}`
  'categories.icons.', // `categories.icons.${key}`
  'home.alertKind.', // `home.alertKind.${mode}`
  'home.repeatMeta.', // `home.repeatMeta.${rule.kind}`
  'edit.quick.', // `edit.quick.${q.key}`
  'edit.repeatValue.', // `edit.repeatValue.${kind}`
  'edit.repeatOption.', // `edit.repeatOption.${k}`
  'settings.name.line', // `settings.name.line${n}` (NameCard cycles through them)
];
const DYNAMIC_KEYS = ['home.today', 'home.tomorrow', 'home.later']; // `home.${sectionKey}`

const PLURAL_SUFFIX = /_(zero|one|two|few|many|other)$/;

function flattenKeys(tree: Tree, prefix = ''): string[] {
  return Object.entries(tree).flatMap(([k, v]) => {
    const key = prefix ? `${prefix}.${k}` : k;
    return typeof v === 'string' ? [key] : flattenKeys(v, key);
  });
}

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === '__tests__' || name === 'locales' ? [] : sourceFiles(path);
    return /\.(ts|tsx)$/.test(name) ? [path] : [];
  });
}

describe('locale keys', () => {
  it('are all referenced from app source (no dead copy)', () => {
    const source = sourceFiles(SRC)
      .map((f) => readFileSync(f, 'utf8'))
      .join('\n');
    const unused = [...new Set(flattenKeys(en as Tree).map((k) => k.replace(PLURAL_SUFFIX, '')))].filter(
      (key) =>
        !DYNAMIC_KEYS.includes(key) &&
        !DYNAMIC_PREFIXES.some((p) => key.startsWith(p)) &&
        !source.includes(`'${key}'`) &&
        !source.includes(`"${key}"`),
    );
    expect(unused).toEqual([]);
  });
});
