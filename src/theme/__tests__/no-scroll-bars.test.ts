import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';

const SRC = join(__dirname, '..', '..');
const SCROLLERS = /<(ScrollView|FlatList|FlashList|SectionList|KeyboardAwareScrollView|ScrollViewContainer|Animated\.ScrollView|Animated\.FlatList)\b/g;

const tsxFiles = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === '__tests__' ? [] : tsxFiles(path);
    return path.endsWith('.tsx') ? [path] : [];
  });

describe('scroll bars', () => {
  it('every scrolling view hides its scroll bars with NO_SCROLL_BARS', () => {
    const missing: string[] = [];
    for (const file of tsxFiles(SRC)) {
      const text = readFileSync(file, 'utf8');
      for (const m of text.matchAll(SCROLLERS)) {
        const tag = text.slice(m.index, text.indexOf('>', m.index + m[0].length));
        if (!tag.includes('NO_SCROLL_BARS')) missing.push(`${file.replace(SRC, 'src')}: <${m[1]}>`);
      }
    }
    expect(missing).toEqual([]);
  });
});
