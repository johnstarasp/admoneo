import en from '../locales/en.json';
import el from '../locales/el.json';

type Tree = { [key: string]: string | Tree };

function flatten(tree: Tree, prefix = ''): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(tree)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (typeof v === 'string') out[key] = v;
    else Object.assign(out, flatten(v, key));
  }
  return out;
}

describe('locales', () => {
  const flatEn = flatten(en as Tree);
  const flatEl = flatten(el as Tree);

  it('have identical key sets', () => {
    expect(Object.keys(flatEl).sort()).toEqual(Object.keys(flatEn).sort());
  });

  it('have no empty values', () => {
    for (const flat of [flatEn, flatEl]) {
      for (const [key, value] of Object.entries(flat)) {
        expect([key, value.trim().length > 0]).toEqual([key, true]);
      }
    }
  });
});
