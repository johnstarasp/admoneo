import { DEFAULT_CATEGORIES } from '@/domain/notes-constants';

import { ICONS } from '@/components/icons';

import { CATEGORY_ICONS, FALLBACK_CATEGORY_ICON, categoryIconSpec } from '../constants';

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

  it('has a fallback that is a real icon key', () => {
    expect(Object.keys(CATEGORY_ICONS)).toContain(FALLBACK_CATEGORY_ICON);
  });

  it('keeps shared icons in step with ICONS', () => {
    expect(CATEGORY_ICONS.note).toEqual(ICONS.note);
    expect(CATEGORY_ICONS.tag).toEqual(ICONS.tag);
    expect(CATEGORY_ICONS.calendar).toEqual(ICONS.calendar);
  });
});
