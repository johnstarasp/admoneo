import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';

import { DRAG_SCROLL_INSETS } from '../scroll';

const SRC = join(__dirname, '..', '..');

const tsxFiles = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === '__tests__' ? [] : tsxFiles(path);
    return path.endsWith('.tsx') ? [path] : [];
  });

describe('drag scroll insets', () => {
  it('keeps the header inset whether or not the page can scroll', () => {
    // A drag turns the page's scrolling off; "automatic" then drops the header's inset and the list jumps up.
    expect(DRAG_SCROLL_INSETS).toEqual({ contentInsetAdjustmentBehavior: 'always' });
  });

  it('every reorderable page (ScrollViewContainer) uses DRAG_SCROLL_INSETS', () => {
    const missing: string[] = [];
    for (const file of tsxFiles(SRC)) {
      const text = readFileSync(file, 'utf8');
      for (const m of text.matchAll(/<ScrollViewContainer\b/g)) {
        const tag = text.slice(m.index, text.indexOf('>', m.index + m[0].length));
        if (!tag.includes('DRAG_SCROLL_INSETS')) missing.push(file.replace(SRC, 'src'));
      }
    }
    expect(missing).toEqual([]);
  });
});
