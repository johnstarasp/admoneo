import { ALL_NOTES } from '@/domain/notes';
import { t } from 'i18next';

import { initI18n } from '@/i18n';
import en from '@/i18n/locales/en.json';
import { makeCategory } from '@test/support/fixtures';

import { filterLabel } from '../filter-label';

const groceries = makeCategory({ id: 'g', name: 'Groceries', color: 'green', icon: 'cart' });
const work = makeCategory({ id: 'w', name: 'Work', color: 'orange', icon: 'briefcase' });
const home = makeCategory({ id: 'h', name: 'Home', color: 'blue', icon: 'home' });
const categories = [groceries, work, home];

describe('filterLabel', () => {
  beforeAll(() => initI18n('en'));
  const label = (f: Partial<typeof ALL_NOTES>) => filterLabel({ ...ALL_NOTES, ...f }, categories, t);

  it('says All notes with nothing ticked', () => {
    expect(label({})).toEqual({ text: 'All notes' });
    expect(en.notes.filterAll).toBe('All notes');
  });

  it('shows one category with its icon and colour', () => {
    expect(label({ categoryIds: ['w'] })).toEqual({
      text: 'Work',
      icon: { ios: 'briefcase.fill', android: 'work' },
      color: 'orange',
    });
  });

  it('names No category and Archived alone', () => {
    expect(label({ noCategory: true })).toEqual({ text: en.notes.filterNone });
    expect(label({ archived: true })).toEqual({ text: en.notes.filterArchived, icon: 'archive' });
  });

  it('lists two filters, in the categories order, then No category, then Archived', () => {
    expect(label({ categoryIds: ['w', 'g'] }).text).toBe('Groceries, Work');
    expect(label({ categoryIds: ['w'], archived: true }).text).toBe('Work, Archived');
    expect(label({ noCategory: true, archived: true }).text).toBe('No category, Archived');
  });

  it('counts three or more', () => {
    expect(label({ categoryIds: ['g', 'w', 'h'] }).text).toBe('3 filters');
    expect(label({ categoryIds: ['g', 'w'], archived: true }).text).toBe('3 filters');
  });
});
