import { View, type LayoutChangeEvent } from 'react-native';

import { Icon } from '@/components/Icon';
import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import type { AlertMode } from '@/domain/types';
import { alertIcon } from '@/features/home/format';
import { useT } from '@/i18n';
import { useTheme } from '@/theme';

import { styles } from './AlertModePicker.styles';

type AlertModePickerProps = {
  options: AlertMode[];
  value: AlertMode;
  onChange: (m: AlertMode) => void;
  /** Too narrow for the segments side by side: one per line. */
  stacked: boolean;
  onLayout: (e: LayoutChangeEvent) => void;
};

/** Segmented Alarm / Notification / Both. */
export const AlertModePicker = ({ options, value, onChange, stacked, onLayout }: AlertModePickerProps) => {
  const t = useT();
  const { colors, shadows } = useTheme();
  return (
    <View
      accessibilityRole="radiogroup"
      testID="alert-mode-picker"
      onLayout={onLayout}
      style={[styles.track, stacked ? styles.trackStacked : null, { backgroundColor: colors.cardPressed }]}>
      {options.map((m) => {
        const selected = m === value;
        return (
          <Pressable
            key={m}
            onPress={() => onChange(m)}
            accessibilityRole="radio"
            accessibilityLabel={t(`home.alertKind.${m}`)}
            accessibilityState={{ selected, checked: selected }}
            hitSlop={2}
            style={[
              styles.segment,
              stacked ? styles.segmentStacked : null,
              selected ? [{ backgroundColor: colors.card }, shadows.card] : null,
            ]}>
            {m === 'both' ? null : <Icon name={alertIcon(m)} size={15} color={selected ? 'text' : 'textMuted'} />}
            <Text
              variant="callout"
              color="text"
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
              style={styles.label}>
              {t(m === 'both' ? 'edit.alertBoth' : `home.alertKind.${m}`)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
};
