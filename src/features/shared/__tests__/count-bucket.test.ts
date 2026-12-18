import { countBucket } from '@/features/shared/selection/count-bucket';

describe('countBucket', () => {
  it.each([
    [1, '1'],
    [2, '2-5'],
    [5, '2-5'],
    [6, '6-20'],
    [20, '6-20'],
    [21, '21+'],
  ])('%i → %s', (n, bucket) => {
    expect(countBucket(n)).toBe(bucket);
  });
});
