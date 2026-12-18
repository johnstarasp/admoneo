import { waitForClock } from '../launch/wait-for-clock';

describe('waitForClock', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('runs once the time has passed and the animation clock has reached the mark', () => {
    let clock = 3000;
    const fn = jest.fn();
    waitForClock(() => clock, 2850, 650, fn, (ms, f) => setTimeout(f, ms));
    jest.advanceTimersByTime(650);
    expect(fn).toHaveBeenCalledTimes(1);
    clock = 0;
  });

  it('waits for a clock running late (dropped frames at a cold start)', () => {
    let clock = 2550; // 300 ms behind
    const fn = jest.fn();
    waitForClock(() => clock, 2850, 650, fn, (ms, f) => setTimeout(f, ms));
    jest.advanceTimersByTime(650);
    expect(fn).not.toHaveBeenCalled();
    clock = 2850;
    jest.advanceTimersByTime(300);
    expect(fn).toHaveBeenCalledTimes(1);
  });
});
