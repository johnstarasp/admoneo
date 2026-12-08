import { View, type LayoutChangeEvent, type TextLayoutEvent } from 'react-native';

import { Text } from '@/components/Text';
import { useT } from '@/i18n';
import { useTextScale } from '@/theme/useTextScale';

import { STACK_AT_SCALE, TITLE_MAX_SCALE } from './constants';
import { HeaderButton } from './HeaderButton';
import { HeaderMarkContainer } from './HeaderMarkContainer';
import { styles } from './HomeHeader.styles';

type HomeHeaderProps = {
  subtitle: string;
  onHistory: () => void;
  onSettings: () => void;
  markSize: number;
  /** Vertical offset that centres the mark on the title's capitals (negative = up). */
  markLift: number;
  onTitleTextLayout: (e: TextLayoutEvent) => void;
  onTitleLayout: (e: LayoutChangeEvent) => void;
};

/** Brand mark + large title + "Thu, Dec 3 · 4 today", with History and Settings buttons. */
export const HomeHeader = ({
  subtitle,
  onHistory,
  onSettings,
  markSize,
  markLift,
  onTitleTextLayout,
  onTitleLayout,
}: HomeHeaderProps) => {
  const t = useT();
  const { fontScale } = useTextScale();
  const stacked = fontScale >= STACK_AT_SCALE;
  return (
    <View style={[styles.row, stacked && styles.rowStacked]}>
      <View style={styles.titles}>
        <View style={styles.titleRow}>
          <View style={{ top: markLift }}>
            <HeaderMarkContainer size={markSize} />
          </View>
          <Text
            variant="largeTitle"
            accessibilityRole="header"
            numberOfLines={1}
            adjustsFontSizeToFit
            maxFontSizeMultiplier={TITLE_MAX_SCALE}
            onTextLayout={onTitleTextLayout}
            onLayout={onTitleLayout}
            style={styles.title}>
            {t('home.title')}
          </Text>
        </View>
        <Text variant="body" color="textMuted">
          {subtitle}
        </Text>
      </View>
      <View style={[styles.buttons, stacked && styles.buttonsStacked]}>
        <HeaderButton icon="clock" label={t('a11y.openHistory')} onPress={onHistory} />
        <HeaderButton icon="gear" label={t('a11y.openSettings')} onPress={onSettings} />
      </View>
    </View>
  );
};
