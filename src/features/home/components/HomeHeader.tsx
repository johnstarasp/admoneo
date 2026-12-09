import { View, type LayoutChangeEvent, type TextLayoutEvent } from 'react-native';

import { Text } from '@/components/Text';
import { useT } from '@/i18n';

import { TITLE_MAX_SCALE } from './constants';
import { HeaderMarkContainer } from './HeaderMarkContainer';
import { styles } from './HomeHeader.styles';

type HomeHeaderProps = {
  subtitle: string;
  markSize: number;
  /** Vertical offset that centres the mark on the title's capitals (negative = up). */
  markLift: number;
  onTitleTextLayout: (e: TextLayoutEvent) => void;
  onTitleLayout: (e: LayoutChangeEvent) => void;
};

/** Brand mark + large title + "Thu, Dec 3 · 4 today". History and Settings are bottom tabs. */
export const HomeHeader = ({
  subtitle,
  markSize,
  markLift,
  onTitleTextLayout,
  onTitleLayout,
}: HomeHeaderProps) => {
  const t = useT();
  return (
    <View style={styles.row}>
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
    </View>
  );
};
