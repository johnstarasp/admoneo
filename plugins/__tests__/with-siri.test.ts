/**
 * @jest-environment node
 */
import fs from 'fs';
import path from 'path';

const plugin: { stringsBody: (table: Record<string, string>) => string } = require('../with-siri');
const tables: Record<string, Record<string, string>> = require('../../native/siri/strings');

const siriDir = path.join(__dirname, '..', '..', 'native', 'siri');

/** Every `LocalizedStringResource("…", table: "Siri")` key the Swift files use. */
const swiftKeys = (): string[] => {
  const keys = new Set<string>();
  for (const file of fs.readdirSync(siriDir).filter((f) => f.endsWith('.swift'))) {
    const source = fs.readFileSync(path.join(siriDir, file), 'utf8');
    for (const match of source.matchAll(/LocalizedStringResource\("((?:[^"\\]|\\.)*)", table: "Siri"\)/g)) {
      keys.add(match[1]);
    }
  }
  return [...keys].sort();
};

describe('with-siri', () => {
  it('writes a .strings file, escaping quotes and backslashes', () => {
    expect(plugin.stringsBody({ 'Say "hi"': 'Πες «γεια»', 'a\\b': 'c' })).toBe(
      '"Say \\"hi\\"" = "Πες «γεια»";\n"a\\\\b" = "c";\n',
    );
  });

  it('has an English and a Greek title for every Siri string the Swift files use', () => {
    const keys = swiftKeys();
    expect(keys.length).toBeGreaterThanOrEqual(9);
    expect(Object.keys(tables.en).sort()).toEqual(keys);
    expect(Object.keys(tables.el).sort()).toEqual(keys);
    for (const value of Object.values(tables.el)) expect(value.trim()).not.toBe('');
  });

  it('names the app in every Siri phrase (Apple rejects a phrase without it)', () => {
    const source = fs.readFileSync(path.join(siriDir, 'AdmoneoShortcuts.swift'), 'utf8');
    const phrases = [...source.matchAll(/phrases: \[([^\]]*)\]/g)].flatMap((m) => m[1].split('", "'));
    expect(phrases.length).toBeGreaterThanOrEqual(5);
    for (const phrase of phrases) expect(phrase).toContain('\\(.applicationName)');
  });

  it('is listed in app.json', () => {
    const app = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'app.json'), 'utf8'));
    expect(app.expo.plugins).toContain('./plugins/with-siri.js');
  });
});
