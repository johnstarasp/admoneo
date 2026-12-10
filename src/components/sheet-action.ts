import type { IconName } from './icons';

/** One row of an action sheet. */
export type SheetAction<K extends string = string> = {
  key: K;
  label: string;
  icon?: IconName;
  /** Drawn in the alarm colour (Delete). */
  destructive?: boolean;
  /** The current choice: a tint check at the row's end. */
  checked?: boolean;
};
