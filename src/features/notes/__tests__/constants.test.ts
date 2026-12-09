import { DEFAULT_CATEGORIES } from '@/domain/notes-constants';

import { CATEGORY_ICONS, categoryIconSpec } from '../constants';

describe('category icons', () => {
  it('resolves every default category icon to a real entry', () => {
    for (const { icon } of DEFAULT_CATEGORIES) {
      expect(CATEGORY_ICONS[icon]).toBeDefined();
      expect(categoryIconSpec(icon)).toBe(CATEGORY_ICONS[icon]);
    }
  });

  it('falls back for an unknown key', () => {
    expect(categoryIconSpec('nope')).toBe(CATEGORY_ICONS.tag);
  });

  it('offers about 40 icons', () => {
    expect(Object.keys(CATEGORY_ICONS).length).toBeGreaterThanOrEqual(38);
  });
});
