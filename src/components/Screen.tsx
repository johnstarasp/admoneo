import type { ReactNode } from 'react';
import { type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';
import { useTheme } from '@/theme';

import { styles } from './Screen.styles';

type ScreenProps = {
  children: ReactNode;
  edges?: Edge[];
  style?: StyleProp<ViewStyle>;
};

export const Screen = ({
  children,
  edges = ['top', 'left', 'right'],
  style,
}: ScreenProps) => {
  const { colors } = useTheme();
  return (
    <SafeAreaView edges={edges} style={[styles.fill, { backgroundColor: colors.background }, style]}>
      {children}
    </SafeAreaView>
  );
};
