import { createSerialQueue } from '@/data/db/serial-queue';

describe('createSerialQueue', () => {
  it('runs ops one at a time, in order, even when they await', async () => {
    const queue = createSerialQueue();
    const log: string[] = [];
    const op = (name: string, ms: number) => async () => {
      log.push(`${name}:start`);
      await new Promise((r) => setTimeout(r, ms));
      log.push(`${name}:end`);
      return name;
    };
    const results = await Promise.all([queue.run(op('a', 20)), queue.run(op('b', 1)), queue.run(op('c', 5))]);
    expect(results).toEqual(['a', 'b', 'c']);
    expect(log).toEqual(['a:start', 'a:end', 'b:start', 'b:end', 'c:start', 'c:end']);
  });

  it('a failing op rejects its caller and never blocks the next', async () => {
    const queue = createSerialQueue();
    await expect(queue.run(async () => Promise.reject(new Error('boom')))).rejects.toThrow('boom');
    await expect(queue.run(async () => 2)).resolves.toBe(2);
  });
});
