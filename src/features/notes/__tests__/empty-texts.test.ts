import { ALL_NOTES } from '@/domain/notes';
import { t } from 'i18next';

import { initI18n } from '@/i18n';
import en from '@/i18n/locales/en.json';

import { emptyTexts } from '../empty-texts';

describe('Notes emptyTexts', () => {
  beforeAll(() => initI18n('en'));

  it('no notes at all: the first-note texts and the note paper', () => {
    expect(emptyTexts(false, ALL_NOTES, false, t)).toEqual({
      title: en.notes.emptyTitle,
      body: en.notes.emptyBody,
      illustration: 'noNotes',
    });
  });

  it('a search with no matches: the magnifier', () => {
    expect(emptyTexts(true, ALL_NOTES, true, t)).toEqual({
      title: en.notes.emptySearch,
      body: en.notes.emptySearchBody,
      illustration: 'noResults',
    });
  });

  it('an empty archive: the archive box', () => {
    expect(emptyTexts(true, { ...ALL_NOTES, archived: true }, false, t)).toEqual({
      title: en.notes.emptyArchived,
      body: null,
      illustration: 'noArchived',
    });
  });

  it('nothing under a category filter: the note paper', () => {
    expect(emptyTexts(true, { ...ALL_NOTES, categoryIds: ['c'] }, false, t)).toEqual({
      title: en.notes.emptyFilter,
      body: null,
      illustration: 'noNotes',
    });
  });
});
