import { getAnalytics, logEvent, logScreenView } from '@react-native-firebase/analytics';
import Storage from 'expo-sqlite/kv-store';

import * as settings from '@/data/settings';
import { updateSettings } from '@/data/settings';
import { findForbiddenParams } from '@test/support/analytics-guard';

import { analytics, screenNameFor } from '../analytics';

const mockedLogEvent = logEvent as jest.Mock;
const mockedLogScreenView = logScreenView as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  Storage.clear();
  updateSettings({});
});

describe('analytics facade', () => {
  it('sends nothing while consent is unknown or denied', () => {
    analytics.event('reminder_done', { source: 'hero' });
    analytics.screen('home');
    updateSettings({ diagnosticsConsent: 'denied' });
    analytics.event('history_filter', { filter: 'done' });
    analytics.screen('history');
    expect(mockedLogEvent).not.toHaveBeenCalled();
    expect(mockedLogScreenView).not.toHaveBeenCalled();
  });

  it('forwards typed events and screen views once consent is granted', () => {
    updateSettings({ diagnosticsConsent: 'granted' });
    analytics.event('reminder_snoozed', { source: 'notification' });
    analytics.event('date_picker_opened');
    analytics.screen('reminder_detail');
    expect(mockedLogEvent).toHaveBeenCalledWith(getAnalytics(), 'reminder_snoozed', { source: 'notification' });
    expect(mockedLogEvent).toHaveBeenCalledWith(getAnalytics(), 'date_picker_opened', undefined);
    expect(mockedLogScreenView).toHaveBeenCalledWith(getAnalytics(), {
      screen_name: 'reminder_detail',
      screen_class: 'reminder_detail',
    });
  });

  it('never throws, whether the native call throws, rejects or the settings read fails', async () => {
    updateSettings({ diagnosticsConsent: 'granted' });
    mockedLogEvent.mockImplementationOnce(() => {
      throw new Error('native');
    });
    expect(() => analytics.event('repeat_stopped')).not.toThrow();
    mockedLogScreenView.mockImplementationOnce(() => Promise.reject(new Error('native')));
    expect(() => analytics.screen('home')).not.toThrow();
    const spy = jest.spyOn(settings, 'getSettings').mockImplementation(() => {
      throw new Error('kv');
    });
    expect(() => analytics.event('repeat_stopped')).not.toThrow();
    spy.mockRestore();
    await Promise.resolve();
  });
});

describe('screenNameFor', () => {
  it.each([
    ['/', 'home'],
    ['/history', 'history'],
    ['/notes', 'notes'],
    ['/settings', 'settings'],
    ['/reminder/new', 'reminder_new'],
    ['/reminder/abc', 'reminder_detail'],
    ['/reminder/abc/edit', 'reminder_edit'],
    ['/note/abc', 'note'],
    ['/categories', 'categories'],
  ])('maps %s to %s (no ids)', (path, name) => {
    expect(screenNameFor(path)).toBe(name);
  });

  it('returns null for unknown routes', () => {
    expect(screenNameFor('/nope/deeper/still')).toBeNull();
  });
});

describe('param guard', () => {
  it('flags free text, unknown params and unknown events', () => {
    expect(findForbiddenParams('reminder_done', { source: 'hero' })).toEqual([]);
    expect(findForbiddenParams('reminder_done', { source: 'Buy milk' })).toEqual(['reminder_done.source=Buy milk']);
    expect(findForbiddenParams('reminder_done', { title: 'x' })).toEqual(['reminder_done.title=x']);
    expect(findForbiddenParams('made_up', undefined)).toEqual(['made_up (unknown event)']);
    expect(findForbiddenParams('history_search', { query_length_bucket: '4-10', result_count_bucket: '0' })).toEqual(
      [],
    );
  });
});
