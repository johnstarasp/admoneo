import { View } from 'react-native';

import { Chip } from '@/features/edit/components/Chip';

import { styles } from '../SettingsScreen.styles';

type ChoiceProps<T extends string> = {
  options: readonly (readonly [T, string])[];
  value: T;
  onChange: (v: T) => void;
  label: (key: string) => string;
};

/** A single-choice row of chips (theme, language). */
export const Choice = <T extends string,>({ options, value, onChange, label }: ChoiceProps<T>) => (
  <View accessibilityRole="radiogroup" style={styles.wrap}>
    {options.map(([v, key]) => (
      <Chip key={v} label={label(key)} selected={v === value} accessibilityRole="radio" onPress={() => onChange(v)} />
    ))}
  </View>
);
