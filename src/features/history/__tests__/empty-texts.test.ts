import { t } from 'i18next';

import { initI18n } from '@/i18n';
import en from '@/i18n/locales/en.json';

import { emptyTexts } from '../empty-texts';

describe('History emptyTexts', () => {
  beforeAll(() => initI18n('en'));

  it('nothing yet: the calendar and clock, with the 90-day note', () => {
    expect(emptyTexts('all', false, t)).toEqual({
      title: en.history.emptyAll,
      body: en.history.emptyAllBody,
      illustration: 'noHistory',
    });
  });

  it.each([
    ['done', en.history.emptyDone],
    ['missed', en.history.emptyMissed],
  ] as const)('an empty %s filter: the calendar and clock', (filter, title) => {
    expect(emptyTexts(filter, false, t)).toEqual({ title, body: null, illustration: 'noHistory' });
  });

  it('a search with no matches: the magnifier, whatever the filter', () => {
    expect(emptyTexts('done', true, t)).toEqual({
      title: en.history.emptySearch,
      body: en.history.emptySearchBody,
      illustration: 'noResults',
    });
  });
});
