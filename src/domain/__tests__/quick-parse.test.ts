import { parseQuickAdd, type QuickParseOptions, type QuickRepeat } from '../quick-parse';
import type { Weekday } from '../types';

/** Local wall-clock time "YYYY-MM-DD HH:MM" (tests run in Europe/Athens). */
const T = (s: string): number => {
  const [date, time = '09:00'] = s.split(' ');
  const [y, m, d] = date.split('-').map(Number);
  const [h, min] = time.split(':').map(Number);
  return new Date(y, m - 1, d, h, min).getTime();
};

// Thu 10 Dec 2026, 12:00
const NOON = T('2026-12-10 12:00');
const DAWN = T('2026-12-10 05:00');
const EVENING = T('2026-12-10 19:00');
const LATE = T('2026-12-10 23:30');

type Expect = { title?: string; at: string; repeat?: QuickRepeat };
type Case = [text: string, expected: Expect | null, options?: Partial<QuickParseOptions>];

const EN: QuickParseOptions = { now: NOON, lang: 'en', uses24h: true };
const EL: QuickParseOptions = { now: NOON, lang: 'el', uses24h: true };

const daily: QuickRepeat = { kind: 'daily' };
const weekdays: QuickRepeat = { kind: 'weekdays' };
const monthly: QuickRepeat = { kind: 'monthly' };
const weekly = (...days: Weekday[]): QuickRepeat => ({ kind: 'weekly', days });
const everyN = (interval: number): QuickRepeat => ({ kind: 'everyNDays', interval });

// Rest parameters: Jest reads a test function with more parameters than the row as one taking `done`.
const check = (base: QuickParseOptions) => (...[text, expected, options]: Case) => {
  const result = parseQuickAdd(text, { ...base, ...options });
  if (expected === null) {
    expect(result).toBeNull();
    return;
  }
  expect(result).not.toBeNull();
  if (!result) return;
  expect(new Date(result.at).toString()).toBe(new Date(T(expected.at)).toString());
  if (expected.title !== undefined) expect(result.title).toBe(expected.title);
  expect(result.repeat).toEqual(expected.repeat);
};

const english: Case[] = [
  // relative days
  ['Call mom tomorrow at 6', { title: 'Call mom', at: '2026-12-11 18:00' }],
  ['Call mom tomorrow', { title: 'Call mom', at: '2026-12-11 09:00' }],
  ['today at 5pm pay rent', { title: 'pay rent', at: '2026-12-10 17:00' }],
  ['Dentist day after tomorrow', { title: 'Dentist', at: '2026-12-12 09:00' }],
  ['Dentist the day after tomorrow at 10', { title: 'Dentist', at: '2026-12-12 10:00' }],
  ['Report tmrw 3pm', { title: 'Report', at: '2026-12-11 15:00' }],
  ['TOMORROW at 6 call mom', { title: 'call mom', at: '2026-12-11 18:00' }],
  ['Call mom today at 6', { title: 'Call mom', at: '2026-12-10 18:00' }],
  ['Call mom today at 11', { title: 'Call mom', at: '2026-12-10 23:00' }],
  ['Call mom today at 9am', null],
  ['Take out trash tonight', { title: 'Take out trash', at: '2026-12-10 20:00' }],
  ['Take out trash tonight at 9', { title: 'Take out trash', at: '2026-12-10 21:00' }],
  ['Movie tonight at 11', { title: 'Movie', at: '2026-12-10 23:00' }],
  ['Call tomorrow morning', { title: 'Call', at: '2026-12-11 09:00' }],
  ['Call tomorrow evening', { title: 'Call', at: '2026-12-11 20:00' }],
  ['Call tomorrow afternoon', { title: 'Call', at: '2026-12-11 15:00' }],
  ['Call tomorrow night', { title: 'Call', at: '2026-12-11 21:00' }],
  ['Gym tomorrow at 7 in the morning', { title: 'Gym', at: '2026-12-11 07:00' }],
  ['Gym tomorrow at 7', { title: 'Gym', at: '2026-12-11 07:00' }],
  ['Dinner tomorrow at 8 in the evening', { title: 'Dinner', at: '2026-12-11 20:00' }],
  ['Pills this evening', { title: 'Pills', at: '2026-12-10 20:00' }],
  ['Pills this morning', null],
  ['Pills this afternoon', { title: 'Pills', at: '2026-12-10 15:00' }],
  ['Lunch tomorrow at noon', { title: 'Lunch', at: '2026-12-11 12:00' }],
  ['Call at noon', { title: 'Call', at: '2026-12-11 12:00' }],
  ['Check the oven at midnight', { title: 'Check the oven', at: '2026-12-11 00:00' }],
  ['Call mom, tomorrow at 6', { title: 'Call mom', at: '2026-12-11 18:00' }],
  ['Call mom - tomorrow', { title: 'Call mom', at: '2026-12-11 09:00' }],
  ['Call mom tomorrow at 6 please', { title: 'Call mom please', at: '2026-12-11 18:00' }],
  ['tomorrow', { title: '', at: '2026-12-11 09:00' }],
  ['Pay tomorrow at 6 in the morning', { title: 'Pay', at: '2026-12-11 06:00' }],
  ['Pay tomorrow at 2 at night', { title: 'Pay', at: '2026-12-11 02:00' }],
  ['Pay tomorrow at 11 at night', { title: 'Pay', at: '2026-12-11 23:00' }],

  // times alone
  ['Call mom at 6', { title: 'Call mom', at: '2026-12-10 18:00' }],
  ['Call mom at 6', { at: '2026-12-10 06:00' }, { now: DAWN }],
  ['Call mom at 6', { at: '2026-12-11 06:00' }, { now: EVENING }],
  ['Call mom at 6', { at: '2026-12-11 06:00' }, { now: T('2026-12-10 18:00') }],
  ['Call mom at 6', { at: '2026-12-10 18:00' }, { now: T('2026-12-10 06:00') }],
  ['Meds 6pm', { title: 'Meds', at: '2026-12-10 18:00' }],
  ['Meds 6 pm', { title: 'Meds', at: '2026-12-10 18:00' }],
  ['Meds 6p.m.', { title: 'Meds', at: '2026-12-10 18:00' }],
  ['Meds 6 P.M.', { title: 'Meds', at: '2026-12-10 18:00' }],
  ['Meds 6PM', { title: 'Meds', at: '2026-12-10 18:00' }],
  ['Vitamins 9am', { title: 'Vitamins', at: '2026-12-11 09:00' }],
  ['Vitamins 9 a.m.', { title: 'Vitamins', at: '2026-12-11 09:00' }],
  ['Vitamins 9am', { at: '2026-12-10 09:00' }, { now: DAWN }],
  ['Meeting 14:30', { title: 'Meeting', at: '2026-12-10 14:30' }],
  ['Meeting 11:30', { title: 'Meeting', at: '2026-12-10 23:30' }],
  ['Meeting 09:30', { title: 'Meeting', at: '2026-12-11 09:30' }],
  ['Meeting at 18.30', { title: 'Meeting', at: '2026-12-10 18:30' }],
  ['Standup at 9:15am', { title: 'Standup', at: '2026-12-11 09:15' }],
  ['Call at 12', { title: 'Call', at: '2026-12-11 12:00' }],
  ['Call at 12am', { title: 'Call', at: '2026-12-11 00:00' }],
  ['Call at 12pm', { title: 'Call', at: '2026-12-11 12:00' }],
  ['Call at 12:30pm', { title: 'Call', at: '2026-12-10 12:30' }],
  ['Call at 0:30', { title: 'Call', at: '2026-12-11 00:30' }],
  ["Call at 6 o'clock", { title: 'Call', at: '2026-12-10 18:00' }],
  ['Call at 23:59', { title: 'Call', at: '2026-12-10 23:59' }],
  ['Call at 24:00', null],
  ['Call at 6:75', null],
  ['Bake 6:30pm', { title: 'Bake', at: '2026-12-10 18:30' }],
  ['Bake @ 7pm', { title: 'Bake', at: '2026-12-10 19:00' }],
  ['Call at 11', { at: '2026-12-11 11:00' }, { now: LATE }],
  ['Call at 13', { title: 'Call', at: '2026-12-10 13:00' }],
  ['Call at 1', { title: 'Call', at: '2026-12-10 13:00' }],

  // in …
  ['Take out food in 20 minutes', { title: 'Take out food', at: '2026-12-10 12:20' }],
  ['in 20 min stretch', { title: 'stretch', at: '2026-12-10 12:20' }],
  ['in 2 hours call back', { title: 'call back', at: '2026-12-10 14:00' }],
  ['call back in 2h', { title: 'call back', at: '2026-12-10 14:00' }],
  ['in an hour', { title: '', at: '2026-12-10 13:00' }],
  ['Tea in half an hour', { title: 'Tea', at: '2026-12-10 12:30' }],
  ['Water plants in 3 days', { title: 'Water plants', at: '2026-12-13 09:00' }],
  ['Water plants in 3 days at 6', { title: 'Water plants', at: '2026-12-13 18:00' }],
  ['Check in a week', { title: 'Check', at: '2026-12-17 09:00' }],
  ['Check in 2 weeks', { title: 'Check', at: '2026-12-24 09:00' }],
  ['Stretch in 1 hour', { at: '2026-12-10 13:00' }, { now: NOON + 42_000 }],
  ['Stretch in 90 minutes', { title: 'Stretch', at: '2026-12-10 13:30' }],
  ['Stretch in five minutes', { title: 'Stretch', at: '2026-12-10 12:05' }],
  ['Stretch in two hours', { title: 'Stretch', at: '2026-12-10 14:00' }],
  ['Stretch in 45 mins', { title: 'Stretch', at: '2026-12-10 12:45' }],
  ['Stretch in a day', { title: 'Stretch', at: '2026-12-11 09:00' }],
  ['Leave in 45 minutes', { at: '2026-12-11 00:15' }, { now: LATE }],

  // weekdays (today is Thursday)
  ['Meeting Friday 14:30', { title: 'Meeting', at: '2026-12-11 14:30' }],
  ['Meeting on Friday', { title: 'Meeting', at: '2026-12-11 09:00' }],
  ['Meeting next Friday', { title: 'Meeting', at: '2026-12-11 09:00' }],
  ['Meeting next Thursday', { title: 'Meeting', at: '2026-12-17 09:00' }],
  ['Meeting Thursday at 6', { title: 'Meeting', at: '2026-12-10 18:00' }],
  ['Meeting Thursday 9am', { title: 'Meeting', at: '2026-12-17 09:00' }],
  ['Meeting on Monday', { title: 'Meeting', at: '2026-12-14 09:00' }],
  ['Meeting this Sunday at 5', { title: 'Meeting', at: '2026-12-13 17:00' }],
  ['Meeting on Wed', { title: 'Meeting', at: '2026-12-16 09:00' }],
  ['Sat exam on Saturday', { title: 'Sat exam', at: '2026-12-12 09:00' }],
  ['Pay by Friday', { title: 'Pay', at: '2026-12-11 09:00' }],
  ['Meeting monday at 10:15', { title: 'Meeting', at: '2026-12-14 10:15' }],
  ['Meeting next Monday at 6', { title: 'Meeting', at: '2026-12-14 18:00' }],
  ['Meeting Friday evening', { title: 'Meeting', at: '2026-12-11 20:00' }],
  ['Meeting on Tuesday at 8pm', { title: 'Meeting', at: '2026-12-15 20:00' }],
  ['Meeting next Tue', { title: 'Meeting', at: '2026-12-15 09:00' }],

  // dates
  ['Renew passport 5/1', { title: 'Renew passport', at: '2027-01-05 09:00' }],
  ['Renew passport on 5/1 at 10', { title: 'Renew passport', at: '2027-01-05 10:00' }],
  ['Renew passport 5/1', { at: '2027-05-01 09:00' }, { uses24h: false }],
  ['Renew passport 5/1/2027', { title: 'Renew passport', at: '2027-01-05 09:00' }],
  ['Renew passport 5/1/27', { title: 'Renew passport', at: '2027-01-05 09:00' }],
  ['Renew passport 5 Jan', { title: 'Renew passport', at: '2027-01-05 09:00' }],
  ['Renew passport 5th January', { title: 'Renew passport', at: '2027-01-05 09:00' }],
  ['Renew passport Jan 5', { title: 'Renew passport', at: '2027-01-05 09:00' }],
  ['Renew passport January 5th at 3pm', { title: 'Renew passport', at: '2027-01-05 15:00' }],
  ['Renew passport on 5 January 2028', { title: 'Renew passport', at: '2028-01-05 09:00' }],
  ['Renew passport 5 of January', { title: 'Renew passport', at: '2027-01-05 09:00' }],
  ['Party 24 Dec', { title: 'Party', at: '2026-12-24 09:00' }],
  ['Party 24 Dec at 8', { title: 'Party', at: '2026-12-24 08:00' }],
  ['Party 10 Dec at 6', { title: 'Party', at: '2026-12-10 18:00' }],
  ['Party 10 Dec at 9am', { title: 'Party', at: '2027-12-10 09:00' }],
  ['Party 9 Dec', { title: 'Party', at: '2027-12-09 09:00' }],
  ['Party 10/12/2026 at 9am', null],
  ['Pay 31/2', null],
  ['Pay on 31 Feb', null],
  ['Pay 29 Feb', { title: 'Pay', at: '2028-02-29 09:00' }],
  ['Pay on the 15th', { title: 'Pay', at: '2026-12-15 09:00' }],
  ['Pay on the 5th', { title: 'Pay', at: '2027-01-05 09:00' }],
  ['Pay on the 10th at 6', { title: 'Pay', at: '2026-12-10 18:00' }],
  ['Pay on the 31st', { title: 'Pay', at: '2026-12-31 09:00' }],
  ['Concert May 5', { title: 'Concert', at: '2027-05-05 09:00' }],
  ['Dec 31 at 23:00 fireworks', { title: 'fireworks', at: '2026-12-31 23:00' }],
  ['Pay 12/25', { at: '2027-12-25 09:00' }, { uses24h: false, now: T('2026-12-26 12:00') }],
  ['Pay 12/25', { at: '2026-12-25 09:00' }, { uses24h: false }],

  // repeats
  ['Vitamins every day 9am', { title: 'Vitamins', at: '2026-12-11 09:00', repeat: daily }],
  ['Vitamins every day at 6', { title: 'Vitamins', at: '2026-12-10 18:00', repeat: daily }],
  ['Vitamins daily', { title: 'Vitamins', at: '2026-12-11 09:00', repeat: daily }],
  ['Vitamins everyday 8pm', { title: 'Vitamins', at: '2026-12-10 20:00', repeat: daily }],
  ['Vitamins each day 9am', { title: 'Vitamins', at: '2026-12-11 09:00', repeat: daily }],
  ['Every day at 6 call mom', { title: 'call mom', at: '2026-12-10 18:00', repeat: daily }],
  ['Call mom every day tomorrow at 6', { title: 'Call mom', at: '2026-12-11 18:00', repeat: daily }],
  ['Standup every weekday at 9:30', { title: 'Standup', at: '2026-12-11 09:30', repeat: weekdays }],
  ['Standup on weekdays 10am', { title: 'Standup', at: '2026-12-11 10:00', repeat: weekdays }],
  ['Standup every weekday', { at: '2026-12-11 09:00', repeat: weekdays }, { now: T('2026-12-10 10:00') }],
  ['Standup every weekday 9am', { at: '2026-12-14 09:00', repeat: weekdays }, { now: T('2026-12-11 10:00') }],
  ['Trash every week', { title: 'Trash', at: '2026-12-17 09:00', repeat: weekly(4) }],
  ['Trash every week on Monday', { title: 'Trash', at: '2026-12-14 09:00', repeat: weekly(1) }],
  ['Trash weekly at 7pm', { title: 'Trash', at: '2026-12-10 19:00', repeat: weekly(4) }],
  ['Yoga every Monday', { title: 'Yoga', at: '2026-12-14 09:00', repeat: weekly(1) }],
  ['Yoga every Monday and Thursday at 6', { title: 'Yoga', at: '2026-12-10 18:00', repeat: weekly(1, 4) }],
  ['Yoga every Mon, Wed and Fri', { title: 'Yoga', at: '2026-12-11 09:00', repeat: weekly(1, 3, 5) }],
  ['Yoga on Mondays', { title: 'Yoga', at: '2026-12-14 09:00', repeat: weekly(1) }],
  ['Yoga every Friday 14:30', { title: 'Yoga', at: '2026-12-11 14:30', repeat: weekly(5) }],
  ['Rent every month on the 5th', { title: 'Rent', at: '2027-01-05 09:00', repeat: monthly }],
  ['Rent monthly on the 15th at 10', { title: 'Rent', at: '2026-12-15 10:00', repeat: monthly }],
  ['Rent on the 1st of every month', { title: 'Rent', at: '2027-01-01 09:00', repeat: monthly }],
  ['Rent every month', { title: 'Rent', at: '2027-01-10 09:00', repeat: monthly }],
  ['Rent every month at 6', { title: 'Rent', at: '2026-12-10 18:00', repeat: monthly }],
  ['Rent every month on the 31st', { title: 'Rent', at: '2026-12-31 09:00', repeat: monthly }],
  ['Rent every month on the 31st', { at: '2027-03-31 09:00', repeat: monthly }, { now: T('2027-02-10 12:00') }],
  ['Water every 3 days', { title: 'Water', at: '2026-12-11 09:00', repeat: everyN(3) }],
  ['Water every other day at 8pm', { title: 'Water', at: '2026-12-10 20:00', repeat: everyN(2) }],
  ['Water every 1 day', { title: 'Water', at: '2026-12-11 09:00', repeat: daily }],
  ['Water every 30 days', { title: 'Water', at: '2026-12-11 09:00', repeat: everyN(30) }],
  ['Water every 45 days', null],
  ['Birthday every year', null],
  ['Birthday yearly on 5 Jan', null],
  ['Stretch every hour', null],
  ['Clean every 2 weeks', null],
  ['Clean every weekend', null],
  ['Clean every other week', null],
  ['Pay every 3 months', null],
  ['Stretch hourly', null],
];

const greek: Case[] = [
  // relative days
  ['Πάρε τη μαμά αύριο στις 6', { title: 'Πάρε τη μαμά', at: '2026-12-11 18:00' }],
  ['αυριο στις 6 παρε τη μαμα', { title: 'παρε τη μαμα', at: '2026-12-11 18:00' }],
  ['ΑΥΡΙΟ στις 6 φαρμακείο', { title: 'φαρμακείο', at: '2026-12-11 18:00' }],
  ['ΑΎΡΙΟ ΣΤΙΣ 6 φαρμακείο', { title: 'φαρμακείο', at: '2026-12-11 18:00' }],
  ['Φαρμακείο σήμερα στις 5', { title: 'Φαρμακείο', at: '2026-12-10 17:00' }],
  ['Φαρμακείο σημερα στις 7 το βράδυ', { title: 'Φαρμακείο', at: '2026-12-10 19:00' }],
  ['Φαρμακείο μεθαύριο', { title: 'Φαρμακείο', at: '2026-12-12 09:00' }],
  ['Φαρμακείο απόψε', { title: 'Φαρμακείο', at: '2026-12-10 20:00' }],
  ['Φαρμακείο αποψε στις 9', { title: 'Φαρμακείο', at: '2026-12-10 21:00' }],
  ['Φαρμακείο αύριο το πρωί', { title: 'Φαρμακείο', at: '2026-12-11 09:00' }],
  ['Φαρμακείο αύριο πρωί', { title: 'Φαρμακείο', at: '2026-12-11 09:00' }],
  ['Φαρμακείο αύριο το απόγευμα', { title: 'Φαρμακείο', at: '2026-12-11 15:00' }],
  ['Φαρμακείο αύριο το βράδυ', { title: 'Φαρμακείο', at: '2026-12-11 20:00' }],
  ['Φαρμακείο αύριο το μεσημέρι', { title: 'Φαρμακείο', at: '2026-12-11 12:00' }],
  ['Φαρμακείο αύριο τη νύχτα', { title: 'Φαρμακείο', at: '2026-12-11 21:00' }],
  ['Φαρμακείο αύριο στις 7 το πρωί', { title: 'Φαρμακείο', at: '2026-12-11 07:00' }],
  ['Φαρμακείο αύριο στις 8 το βράδυ', { title: 'Φαρμακείο', at: '2026-12-11 20:00' }],
  ['Φαρμακείο αύριο στις 3 το μεσημέρι', { title: 'Φαρμακείο', at: '2026-12-11 15:00' }],
  ['Φαρμακείο αύριο στις 5 το απόγευμα', { title: 'Φαρμακείο', at: '2026-12-11 17:00' }],
  ['Γιατρός αύριο στις 6 και μισή', { title: 'Γιατρός', at: '2026-12-11 18:30' }],
  ['Γιατρός αύριο στις 6 και τέταρτο', { title: 'Γιατρός', at: '2026-12-11 18:15' }],
  ['Γιατρός αύριο στις 7 παρά τέταρτο', { title: 'Γιατρός', at: '2026-12-11 06:45' }],
  ['Γιατρός στις 18:30', { title: 'Γιατρός', at: '2026-12-10 18:30' }],
  ['Γιατρός στις 6', { title: 'Γιατρός', at: '2026-12-10 18:00' }],
  ['Γιατρός 6μμ', { title: 'Γιατρός', at: '2026-12-10 18:00' }],
  ['Γιατρός 6 μ.μ.', { title: 'Γιατρός', at: '2026-12-10 18:00' }],
  ['Γιατρός 9 π.μ.', { title: 'Γιατρός', at: '2026-12-11 09:00' }],
  ['Γιατρός στις 9 το πρωί', { title: 'Γιατρός', at: '2026-12-11 09:00' }],
  ['Γιατρός στις 12 τα μεσάνυχτα', { title: 'Γιατρός', at: '2026-12-11 00:00' }],
  ['Γιατρός σήμερα στις 9 το πρωί', null],
  ['Γιατρός στις 18.30', { title: 'Γιατρός', at: '2026-12-10 18:30' }],
  ['Γιατρός Αύριο, στις 6', { title: 'Γιατρός', at: '2026-12-11 18:00' }],

  // σε …
  ['σε 20 λεπτά βγάλε το φαγητό', { title: 'βγάλε το φαγητό', at: '2026-12-10 12:20' }],
  ['βγάλε το φαγητό σε 20 λεπτα', { title: 'βγάλε το φαγητό', at: '2026-12-10 12:20' }],
  ['Σε 20 Λεπτά βγάλε το φαγητό', { title: 'βγάλε το φαγητό', at: '2026-12-10 12:20' }],
  ['σε 2 ώρες', { title: '', at: '2026-12-10 14:00' }],
  ['Τηλεφώνησε σε μία ώρα', { title: 'Τηλεφώνησε', at: '2026-12-10 13:00' }],
  ['Τηλεφώνησε σε μια ώρα', { title: 'Τηλεφώνησε', at: '2026-12-10 13:00' }],
  ['Τηλεφώνησε σε μισή ώρα', { title: 'Τηλεφώνησε', at: '2026-12-10 12:30' }],
  ['Τηλεφώνησε σε δύο ώρες', { title: 'Τηλεφώνησε', at: '2026-12-10 14:00' }],
  ['Τηλεφώνησε σε πέντε λεπτά', { title: 'Τηλεφώνησε', at: '2026-12-10 12:05' }],
  ['Πότισμα σε 3 μέρες', { title: 'Πότισμα', at: '2026-12-13 09:00' }],
  ['Πότισμα σε 3 ημέρες', { title: 'Πότισμα', at: '2026-12-13 09:00' }],
  ['Πότισμα σε μια εβδομάδα', { title: 'Πότισμα', at: '2026-12-17 09:00' }],
  ['Πότισμα σε 1 λεπτό', { title: 'Πότισμα', at: '2026-12-10 12:01' }],
  ['Πότισμα σε 3 μέρες στις 6', { title: 'Πότισμα', at: '2026-12-13 18:00' }],

  // weekdays
  ['Σύσκεψη την Παρασκευή', { title: 'Σύσκεψη', at: '2026-12-11 09:00' }],
  ['Σύσκεψη Παρασκευή 14:30', { title: 'Σύσκεψη', at: '2026-12-11 14:30' }],
  ['Σύσκεψη την παρασκευη στις 6', { title: 'Σύσκεψη', at: '2026-12-11 18:00' }],
  ['Σύσκεψη το Σάββατο', { title: 'Σύσκεψη', at: '2026-12-12 09:00' }],
  ['Σύσκεψη την Κυριακή στις 11', { title: 'Σύσκεψη', at: '2026-12-13 11:00' }],
  ['Σύσκεψη την επόμενη Πέμπτη', { title: 'Σύσκεψη', at: '2026-12-17 09:00' }],
  ['Σύσκεψη την άλλη Δευτέρα', { title: 'Σύσκεψη', at: '2026-12-14 09:00' }],
  ['Σύσκεψη τη Δευτέρα', { title: 'Σύσκεψη', at: '2026-12-14 09:00' }],
  ['Σύσκεψη Τρίτη', { title: 'Σύσκεψη', at: '2026-12-15 09:00' }],
  ['Σύσκεψη την Τετάρτη 10:00', { title: 'Σύσκεψη', at: '2026-12-16 10:00' }],
  ['Σύσκεψη Πέμπτη', { title: 'Σύσκεψη', at: '2026-12-17 09:00' }],
  ['Σύσκεψη την Παρ', { title: 'Σύσκεψη', at: '2026-12-11 09:00' }],
  ['Σύσκεψη ΤΗΝ ΠΑΡΑΣΚΕΥΗ', { title: 'Σύσκεψη', at: '2026-12-11 09:00' }],
  ['Σύσκεψη την Παρασκευή το απόγευμα', { title: 'Σύσκεψη', at: '2026-12-11 15:00' }],

  // dates
  ['Διαβατήριο 5 Ιανουαρίου', { title: 'Διαβατήριο', at: '2027-01-05 09:00' }],
  ['Διαβατήριο 5 ιανουαριου', { title: 'Διαβατήριο', at: '2027-01-05 09:00' }],
  ['Διαβατήριο στις 5 Ιαν', { title: 'Διαβατήριο', at: '2027-01-05 09:00' }],
  ['Διαβατήριο 5/1', { title: 'Διαβατήριο', at: '2027-01-05 09:00' }],
  ['Διαβατήριο 5/1', { at: '2027-01-05 09:00' }, { uses24h: false }],
  ['Διαβατήριο 15 Μαΐου', { title: 'Διαβατήριο', at: '2027-05-15 09:00' }],
  ['Διαβατήριο 15 Μαιου', { title: 'Διαβατήριο', at: '2027-05-15 09:00' }],
  ['Διαβατήριο 1 Μαρτίου στις 10', { title: 'Διαβατήριο', at: '2027-03-01 10:00' }],
  ['Διαβατήριο την 5η', { title: 'Διαβατήριο', at: '2027-01-05 09:00' }],
  ['Διαβατήριο 24 Δεκεμβρίου', { title: 'Διαβατήριο', at: '2026-12-24 09:00' }],
  ['Διαβατήριο 30 Φεβρουαρίου', null],
  ['Διαβατήριο 5 Ιανουαρίου 2028', { title: 'Διαβατήριο', at: '2028-01-05 09:00' }],

  // repeats
  ['Πλήρωσε ρεύμα κάθε μήνα στις 5', { title: 'Πλήρωσε ρεύμα', at: '2027-01-05 09:00', repeat: monthly }],
  ['Πλήρωσε ρεύμα καθε μηνα στις 5 στις 6', { title: 'Πλήρωσε ρεύμα', at: '2027-01-05 18:00', repeat: monthly }],
  ['Πλήρωσε ρεύμα στις 15 κάθε μήνα', { title: 'Πλήρωσε ρεύμα', at: '2026-12-15 09:00', repeat: monthly }],
  ['Πλήρωσε ρεύμα κάθε 15 του μήνα', { title: 'Πλήρωσε ρεύμα', at: '2026-12-15 09:00', repeat: monthly }],
  ['Πλήρωσε ρεύμα κάθε μήνα στις 18:00', { title: 'Πλήρωσε ρεύμα', at: '2026-12-10 18:00', repeat: monthly }],
  ['Πλήρωσε ρεύμα κάθε μήνα στις 5 το απόγευμα', { title: 'Πλήρωσε ρεύμα', at: '2026-12-10 17:00', repeat: monthly }],
  ['Πλήρωσε ρεύμα κάθε μήνα την 5η', { title: 'Πλήρωσε ρεύμα', at: '2027-01-05 09:00', repeat: monthly }],
  ['Πλήρωσε ρεύμα μηνιαία', { title: 'Πλήρωσε ρεύμα', at: '2027-01-10 09:00', repeat: monthly }],
  ['Βιταμίνες κάθε μέρα στις 9', { title: 'Βιταμίνες', at: '2026-12-11 09:00', repeat: daily }],
  ['Βιταμίνες καθημερινά στις 8 το βράδυ', { title: 'Βιταμίνες', at: '2026-12-10 20:00', repeat: daily }],
  ['Βιταμίνες κάθε ημέρα', { title: 'Βιταμίνες', at: '2026-12-11 09:00', repeat: daily }],
  ['Βιταμίνες ΚΑΘΕ ΜΕΡΑ', { title: 'Βιταμίνες', at: '2026-12-11 09:00', repeat: daily }],
  ['Γυμναστήριο κάθε Δευτέρα', { title: 'Γυμναστήριο', at: '2026-12-14 09:00', repeat: weekly(1) }],
  [
    'Γυμναστήριο κάθε Δευτέρα και Πέμπτη στις 7 το απόγευμα',
    { title: 'Γυμναστήριο', at: '2026-12-10 19:00', repeat: weekly(1, 4) },
  ],
  ['Γυμναστήριο τις Δευτέρες', { title: 'Γυμναστήριο', at: '2026-12-14 09:00', repeat: weekly(1) }],
  ['Γυμναστήριο κάθε εβδομάδα', { title: 'Γυμναστήριο', at: '2026-12-17 09:00', repeat: weekly(4) }],
  ['Γυμναστήριο κάθε βδομάδα την Τρίτη', { title: 'Γυμναστήριο', at: '2026-12-15 09:00', repeat: weekly(2) }],
  ['Γυμναστήριο κάθε Σάββατο', { title: 'Γυμναστήριο', at: '2026-12-12 09:00', repeat: weekly(6) }],
  ['Δουλειά κάθε καθημερινή στις 8', { title: 'Δουλειά', at: '2026-12-11 08:00', repeat: weekdays }],
  ['Δουλειά τις καθημερινές', { title: 'Δουλειά', at: '2026-12-11 09:00', repeat: weekdays }],
  ['Πότισμα κάθε 3 μέρες', { title: 'Πότισμα', at: '2026-12-11 09:00', repeat: everyN(3) }],
  ['Πότισμα μέρα παρά μέρα', { title: 'Πότισμα', at: '2026-12-11 09:00', repeat: everyN(2) }],
  ['Πότισμα κάθε δεύτερη μέρα', { title: 'Πότισμα', at: '2026-12-11 09:00', repeat: everyN(2) }],
  ['Γενέθλια κάθε χρόνο', null],
  ['Φάρμακο κάθε ώρα', null],
  ['Φάρμακο κάθε 2 ώρες', null],
  ['Καθάρισμα κάθε Σαββατοκύριακο', null],
  ['Καθάρισμα κάθε 2 εβδομάδες', null],
  ['Καθάρισμα κάθε 3 μήνες', null],
];

const notUnderstood: string[] = [
  '',
  '   ',
  'Room 6',
  'iPhone 15',
  '6 eggs',
  'Buy 2 milk',
  'Buy 6 eggs and 2 milk',
  'Read chapter 12',
  'Call 6945123456',
  'Morning run',
  'Evening walk',
  'Night shift notes',
  'Buy 1/2 kg flour',
  'May the force be with you',
  'Sun cream',
  'Wed photos',
  'Pay at&t bill',
  'Score 3:2',
  'Pay €18.00',
  '16:9 screen',
  'Monitor 24 inch',
  'Smile every time',
  'Meet at the gym',
  'Catch a train',
  'Tomorrowland tickets',
  'Todays list',
  'Agenda',
  'Day trip ideas',
  'Weekend plans',
  'Monthly report draft',
  'Πάρε 6 αυγά',
  'Δωμάτιο 6',
  'σε 2 κουτιά',
  'Πρωινό με την Άννα',
  'Ημερολόγιο',
  'Βράδυ ταινίας',
  'Κάθε φορά',
  'Κάθε τόσο',
  'Version 2.5',
  'Top 10 films',
  'Chapter 5 notes',
  '5th floor',
  'Mar a Lago',
  'Call at',
  'in minutes',
  'Every',
  'κάθε',
  'Πάρε στις',
];

describe('parseQuickAdd: English', () => {
  it.each(english)('%s', check(EN));
});

describe('parseQuickAdd: Greek', () => {
  it.each(greek)('%s', check(EL));
});

describe('parseQuickAdd: not understood', () => {
  it.each(notUnderstood)('"%s"', (text) => {
    expect(parseQuickAdd(text, EN)).toBeNull();
    expect(parseQuickAdd(text, EL)).toBeNull();
  });
});

describe('parseQuickAdd: either language', () => {
  it.each<[string, string]>([
    ['Πάρε τη μαμά αύριο στις 6', '2026-12-11 18:00'],
    ['Call mom tomorrow at 6', '2026-12-11 18:00'],
    ['σε 20 λεπτά', '2026-12-10 12:20'],
    ['in 20 minutes', '2026-12-10 12:20'],
  ])('%s parses whatever the app language', (text, at) => {
    expect(parseQuickAdd(text, EN)?.at).toBe(T(at));
    expect(parseQuickAdd(text, EL)?.at).toBe(T(at));
  });
});

describe('parseQuickAdd: daylight saving time (Europe/Athens)', () => {
  it.each<[string, string, string, QuickRepeat | undefined]>([
    ['Call tomorrow at 9', '2027-03-27 12:00', '2027-03-28 09:00', undefined],
    ['Vitamins every day at 9', '2027-03-27 20:00', '2027-03-28 09:00', daily],
    ['Vitamins every day at 9', '2026-10-24 12:00', '2026-10-25 09:00', daily],
    ['Call tomorrow at 10', '2026-10-24 12:00', '2026-10-25 10:00', undefined],
    ['Call on Monday at 8', '2027-03-26 12:00', '2027-03-29 08:00', undefined],
    ['Αύριο στις 9 φάρμακο', '2026-10-24 22:00', '2026-10-25 09:00', undefined],
  ])('%s at %s', (text, now, at, repeat) => {
    const r = parseQuickAdd(text, { ...EN, now: T(now) });
    expect(r?.at).toBe(T(at));
    expect(r?.repeat).toEqual(repeat);
  });

  it('a time inside the spring-forward gap becomes the wall time the clock shows', () => {
    const r = parseQuickAdd('Call tomorrow at 3:30am', { ...EN, now: T('2027-03-27 12:00') });
    expect(r?.at).toBe(T('2027-03-28 04:30'));
    expect(r?.time).toEqual({ hour: 4, minute: 30 });
  });

  it('"in 2 hours" is absolute across spring forward', () => {
    const now = T('2027-03-28 01:30');
    expect(parseQuickAdd('Call in 2 hours', { ...EN, now })?.at).toBe(now + 2 * 3_600_000);
  });

  it('"in 3 hours" is absolute across fall back', () => {
    const now = T('2026-10-25 02:00');
    expect(parseQuickAdd('σε 3 ώρες', { ...EL, now })?.at).toBe(now + 3 * 3_600_000);
  });
});

describe('parseQuickAdd: month and year ends', () => {
  it.each<[string, string, string, QuickRepeat | undefined]>([
    ['Call tomorrow at 10', '2027-01-31 12:00', '2027-02-01 10:00', undefined],
    ['Call tomorrow', '2026-12-31 22:00', '2027-01-01 09:00', undefined],
    ['Call at 6', '2026-12-31 22:00', '2027-01-01 06:00', undefined],
    ['Call day after tomorrow', '2027-02-28 12:00', '2027-03-02 09:00', undefined],
    ['Call day after tomorrow', '2028-02-28 12:00', '2028-03-01 09:00', undefined],
    ['Rent every month', '2027-01-31 12:00', '2027-03-31 09:00', monthly],
    ['Rent every month', '2027-01-31 08:00', '2027-01-31 09:00', monthly],
    ['Pay on the 30th', '2027-01-30 12:00', '2027-03-30 09:00', undefined],
    ['Pay in 3 days', '2026-12-31 12:00', '2027-01-03 09:00', undefined],
    ['Pay next Friday', '2026-12-31 12:00', '2027-01-01 09:00', undefined],
    ['Pay 1/1', '2026-12-31 12:00', '2027-01-01 09:00', undefined],
    ['Pay 31 Dec at 23:59', '2026-12-31 23:58', '2026-12-31 23:59', undefined],
    ['Pay in 5 minutes', '2026-12-31 23:58', '2027-01-01 00:03', undefined],
  ])('%s at %s', (text, now, at, repeat) => {
    const r = parseQuickAdd(text, { ...EN, now: T(now) });
    expect(r?.at).toBe(T(at));
    expect(r?.repeat).toEqual(repeat);
  });

  it('"tonight" after the evening has passed is not understood', () => {
    expect(parseQuickAdd('Call tonight', { ...EN, now: LATE })).toBeNull();
    expect(parseQuickAdd('Πάρε απόψε', { ...EL, now: LATE })).toBeNull();
  });
});

describe('parseQuickAdd: result shape', () => {
  it('returns the resolved date, time and the matched ranges of the original text', () => {
    const text = 'Call mom tomorrow at 6';
    const r = parseQuickAdd(text, EN);
    expect(r).toEqual({
      title: 'Call mom',
      at: T('2026-12-11 18:00'),
      date: { year: 2026, month: 12, day: 11 },
      time: { hour: 18, minute: 0 },
      matchedRanges: [{ start: 9, end: 22 }],
    });
    expect(text.slice(9, 22)).toBe('tomorrow at 6');
  });

  it('keeps ranges on the original text when accents and capitals were folded', () => {
    const text = 'Πάρε ΑΎΡΙΟ στις 6 τη μαμά';
    const r = parseQuickAdd(text, EL);
    expect(r?.matchedRanges.map((m) => text.slice(m.start, m.end))).toEqual(['ΑΎΡΙΟ στις 6']);
    expect(r?.title).toBe('Πάρε τη μαμά');
  });

  it('keeps separate ranges for words apart in the text', () => {
    const text = 'Yoga every Monday with Anna at 6';
    const r = parseQuickAdd(text, EN);
    expect(r?.matchedRanges.map((m) => text.slice(m.start, m.end))).toEqual(['every Monday', 'at 6']);
    expect(r?.title).toBe('Yoga with Anna');
  });

  it('handles decomposed accents (combining marks) in the typed text', () => {
    const text = 'Πάρε αύριο στις 6'.normalize('NFD');
    const r = parseQuickAdd(text, EL);
    expect(r?.at).toBe(T('2026-12-11 18:00'));
    expect(r?.title).toBe('Πάρε'.normalize('NFD'));
  });

  it('leaves a second day or time in the title', () => {
    const r = parseQuickAdd('Meeting Friday or Monday', EN);
    expect(r?.at).toBe(T('2026-12-11 09:00'));
    expect(r?.title).toBe('Meeting or Monday');
  });

  it('does not read Date.now()', () => {
    const spy = jest.spyOn(Date, 'now');
    parseQuickAdd('Call mom tomorrow at 6', EN);
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });
});
