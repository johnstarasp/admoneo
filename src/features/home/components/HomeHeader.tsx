import { View, type LayoutChangeEvent, type TextLayoutEvent } from 'react-native';

import { Text } from '@/components/Text';
import { HeaderTextButton } from '@/features/shared/selection/HeaderTextButton';
import { SelectButton } from '@/features/shared/selection/SelectButton';
import type { SelectionHeader } from '@/features/shared/selection/selection-header';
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
  /** Select, or while selecting the count with Cancel and Select all. */
  selection: SelectionHeader;
};

/** Brand mark + large title + "Thu, Dec 3 · 4 today". History and Settings are bottom tabs. */
export const HomeHeader = ({
  subtitle,
  markSize,
  markLift,
  onTitleTextLayout,
  onTitleLayout,
  selection,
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
            {selection.selecting ? selection.title : t('home.title')}
          </Text>
          {!selection.selecting && selection.canSelect ? <SelectButton onPress={selection.onSelect} /> : null}
        </View>
        {selection.selecting ? (
          // The brand mark stays where it is (the launch animation lands on it); the controls take the subtitle's line.
          <View style={styles.selectRow}>
            <HeaderTextButton label={t('actions.cancel')} onPress={selection.onCancel} />
            <HeaderTextButton
              label={t(selection.allSelected ? 'selection.deselectAll' : 'selection.selectAll')}
              onPress={selection.onToggleAll}
            />
          </View>
        ) : (
          <Text variant="body" color="textMuted">
            {subtitle}
          </Text>
        )}
      </View>
    </View>
  );
};
