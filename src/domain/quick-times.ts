export type QuickTimeKey = 'in30' | 'in1h' | 'tonight' | 'tomorrowEvening' | 'tomorrowMorning';
export type QuickTime = { key: QuickTimeKey; at: number };

const MIN = 60_000;
const EVENING_HOUR = 20;
const MORNING_HOUR = 9;

function localAt(base: Date, dayOffset: number, hour: number): number {
  return new Date(base.getFullYear(), base.getMonth(), base.getDate() + dayOffset, hour, 0, 0, 0).getTime();
}

export function quickTimes(now: number): QuickTime[] {
  const d = new Date(now);
  const tonight = localAt(d, 0, EVENING_HOUR);
  const evening: QuickTime =
    now < tonight ? { key: 'tonight', at: tonight } : { key: 'tomorrowEvening', at: localAt(d, 1, EVENING_HOUR) };
  return [
    { key: 'in30', at: now + 30 * MIN },
    { key: 'in1h', at: now + 60 * MIN },
    evening,
    { key: 'tomorrowMorning', at: localAt(d, 1, MORNING_HOUR) },
  ];
}
