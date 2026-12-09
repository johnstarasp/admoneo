import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import { t } from 'i18next';
import type { ReactNode } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { notifyChanged } from '@/data/changes';
import { initI18n } from '@/i18n';
import en from '@/i18n/locales/en.json';
import type { NoteReminder } from '@/services/reminder-service';
import { ThemeProvider } from '@/theme';
import { makeReminder } from '@test/support/fixtures';

import { NoteRemindersSection } from '../components/NoteRemindersSection';
import { NoteRemindersSectionContainer } from '../components/NoteRemindersSectionContainer';
import { noteReminderRows } from '../note-reminder-rows';

const mockService = { loadNoteReminders: jest.fn<Promise<NoteReminder[]>, [string]>() };
jest.mock('@/services/app-services', () => ({ useServices: () => ({ service: mockService }) }));
jest.mock('@/i18n/use-locale', () => ({ useLocale: () => ({ lang: 'en', uses24h: true }) }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));

const metrics = { frame: { x: 0, y: 0, width: 400, height: 900 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const at = (day: number, hour: number) => new Date(2026, 11, day, hour, 0).getTime();

// Newest first, as the service returns them, one per state.
const list: NoteReminder[] = [
  { reminder: makeReminder({ id: 'r5', title: 'Buy milk' }), state: { kind: 'upcoming', at: at(10, 18) } },
  { reminder: makeReminder({ id: 'r4', title: 'Pay rent' }), state: { kind: 'done', at: at(8, 9) } },
  { reminder: makeReminder({ id: 'r3', title: 'Call bank' }), state: { kind: 'missed', at: at(7, 12) } },
  { reminder: makeReminder({ id: 'r2', title: 'Water plants' }), state: { kind: 'stopped', at: null } },
  { reminder: makeReminder({ id: 'r1', title: 'Draft' }), state: { kind: 'none', at: null } },
];

const wrap = (children: ReactNode) => (
  <SafeAreaProvider initialMetrics={metrics}>
    <ThemeProvider preference="light">{children}</ThemeProvider>
  </SafeAreaProvider>
);

describe('NoteRemindersSection', () => {
  beforeAll(() => initI18n('en'));
  beforeEach(() => jest.clearAllMocks());

  it("labels each reminder's state with its date and time, keeping the order (newest first)", async () => {
    const rows = noteReminderRows(list, 'en', true, t);
    expect(rows.map((r) => r.id)).toEqual(['r5', 'r4', 'r3', 'r2', 'r1']);
    expect(rows.map((r) => r.stateLabel)).toEqual([
      'Upcoming · Thu, Dec 10, 18:00',
      'Done · Tue, Dec 8, 09:00',
      'Missed · Mon, Dec 7, 12:00',
      'Stopped',
      'Not scheduled',
    ]);
  });

  it('shows a row per reminder with its title and state, and reports which one was opened', async () => {
    const onOpen = jest.fn();
    await render(wrap(<NoteRemindersSection rows={noteReminderRows(list, 'en', true, t)} onOpenReminder={onOpen} />));
    expect(screen.getByRole('header', { name: en.notes.reminders })).toBeTruthy();
    const rows = screen.getAllByTestId('note-reminder-row');
    expect(rows.map((r) => within(r).getAllByText(/./)[0].props.children)).toEqual([
      'Buy milk',
      'Pay rent',
      'Call bank',
      'Water plants',
      'Draft',
    ]);
    expect(within(rows[0]).getByText('Upcoming · Thu, Dec 10, 18:00')).toBeTruthy();
    expect(within(rows[3]).getByText(en.notes.reminderStopped)).toBeTruthy();
    await fireEvent.press(rows[1]);
    expect(onOpen).toHaveBeenCalledWith('r4');
  });

  it('renders nothing for an empty list', async () => {
    await render(wrap(<NoteRemindersSection rows={[]} onOpenReminder={jest.fn()} />));
    expect(screen.queryByRole('header', { name: en.notes.reminders })).toBeNull();
    expect(screen.queryAllByTestId('note-reminder-row')).toEqual([]);
  });

  it("container: loads the note's reminders live and opens a reminder's detail", async () => {
    mockService.loadNoteReminders.mockResolvedValue([]);
    await render(wrap(<NoteRemindersSectionContainer noteId="n1" />));
    expect(mockService.loadNoteReminders).toHaveBeenCalledWith('n1');
    expect(screen.queryByRole('header', { name: en.notes.reminders })).toBeNull();

    mockService.loadNoteReminders.mockResolvedValue(list.slice(0, 1));
    await act(async () => notifyChanged());
    await fireEvent.press(await screen.findByTestId('note-reminder-row'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/reminder/[id]', params: { id: 'r5', fromNoteId: 'n1' } });
  });
});
