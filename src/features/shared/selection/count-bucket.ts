export type CountBucket = '1' | '2-5' | '6-20' | '21+';

/** A bulk action's size for analytics: never the exact count. */
export const countBucket = (n: number): CountBucket => {
  if (n <= 1) return '1';
  if (n <= 5) return '2-5';
  if (n <= 20) return '6-20';
  return '21+';
};
