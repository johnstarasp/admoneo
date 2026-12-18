import type { IconName } from '@/components/Icon';

/** One button on the selection bar. Hidden when it doesn't apply; `disabled` when nothing is selected. */
export type SelectionBarAction = {
  key: string;
  label: string;
  icon: IconName;
  destructive?: boolean;
  disabled?: boolean;
  onPress: () => void;
};
