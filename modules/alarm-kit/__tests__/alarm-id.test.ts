import { createHash } from 'crypto';

/**
 * Reference implementation of `AlarmId.uuid(for:)` in `ios/AlarmId.swift`, pinning its test vectors.
 * The Swift side is checked against the same vectors (swiftc run recorded in the Task 2 report);
 * if either side changes, already-scheduled alarms would get new ids and ring twice after an edit.
 *
 * SHA-256("reminderapp.alarm:" + occurrenceId as UTF-8), first 16 bytes, RFC 4122 v5 + variant bits.
 */
function alarmUuid(occurrenceId: string): string {
  const b = createHash('sha256').update(`reminderapp.alarm:${occurrenceId}`, 'utf8').digest().subarray(0, 16);
  b[6] = (b[6] & 0x0f) | 0x50;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = b.toString('hex').toUpperCase();
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

describe('alarm id derivation (mirror of ios/AlarmId.swift)', () => {
  it.each([
    ['r1@1733990400000', '5D309082-D97C-50E4-9DA7-8E8D980BAAA8'],
    ['Ωμέγα@1', '11BD3E80-5A3B-56E9-974F-B1559396F38E'],
  ])('%s → %s', (occurrenceId, expected) => {
    expect(alarmUuid(occurrenceId)).toBe(expected);
  });

  it('is a version 5, RFC 4122 variant UUID and differs per occurrence', () => {
    const a = alarmUuid('r1@1733990400000');
    expect(a[14]).toBe('5');
    expect(['8', '9', 'A', 'B']).toContain(a[19]);
    expect(alarmUuid('r1@1733990460000')).not.toBe(a);
  });
});
