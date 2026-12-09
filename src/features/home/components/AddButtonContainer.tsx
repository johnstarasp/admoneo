import { memo, useState } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';

import { AddButton } from './AddButton';
import { canUseGlass } from './can-use-glass';

type AddButtonContainerProps = { onPress: () => void; style?: StyleProp<ViewStyle>; accessibilityLabel?: string };

/** Decides once whether the add button can use Liquid Glass. */
export const AddButtonContainer = memo((props: AddButtonContainerProps) => {
  const [glass] = useState(canUseGlass);
  return <AddButton {...props} glass={glass} />;
});
AddButtonContainer.displayName = 'AddButtonContainer';
