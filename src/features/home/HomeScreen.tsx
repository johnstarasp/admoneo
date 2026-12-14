import { FlashList, type ListRenderItem } from '@shopify/flash-list';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import type { AnimatedStyle } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { HomeItem } from '@/domain/home';
import { useT } from '@/i18n';
import { space, useTheme, NO_SCROLL_BARS } from '@/theme';

import { AddButtonContainer } from './components/AddButtonContainer';
import { AllClearCelebrationContainer } from './components/AllClearCelebrationContainer';
import { DiagnosticsConsentCard } from './components/DiagnosticsConsentCard';
import { EmptyState } from './components/EmptyState';
import { HomeHeaderContainer } from './components/HomeHeaderContainer';
import { NextUpCardContainer } from './components/NextUpCardContainer';
import { PinnedNotesCardContainer } from './components/PinnedNotesCardContainer';
import { ReminderRowContainer } from './components/ReminderRowContainer';
import { SectionHeader } from './components/SectionHeader';
import { SignInCard } from './components/SignInCard';
import { SavedBannerContainer } from './components/SavedBannerContainer';
import { homeKeyOf, homeTypeOf, type HomeListItem } from './home-list';
import { addReminder, editReminder, openReminder, openSettings } from './home-navigation';
import { styles } from './HomeScreen.styles';
import type { HomeActionSource } from './use-home-view-model';

type HomeScreenProps = {
  data: HomeListItem[];
  /** The minute clock: FlashList re-runs renderItem when it changes. */
  now: number;
  isEmpty: boolean;
  subtitle: string;
  nextUp: HomeItem | null;
  showConsentCard: boolean;
  showSignInCard: boolean;
  onAnswerConsent: (granted: boolean) => void;
  onDismissSignInCard: () => void;
  onDone: (occId: string, source: HomeActionSource) => void;
  onSnooze: (occId: string, source: HomeActionSource) => void;
  onHeroDone: (occId: string) => void;
  onHeroSnooze: (occId: string) => void;
  onDelete: (item: HomeItem) => void;
  /** Goes up by one each time completing today's last open reminder should celebrate (0 = never yet). */
  celebrationKey: number;
  /** The empty state's illustration float (still when Home is not focused). */
  emptyIllustrationStyle: StyleProp<AnimatedStyle<StyleProp<ViewStyle>>>;
};

/** Home: header, optional cards, pinned notes, the Next up hero, then Today / Tomorrow / Later, and the add button. */
export const HomeScreen = ({
  data,
  now,
  isEmpty,
  subtitle,
  nextUp,
  showConsentCard,
  showSignInCard,
  onAnswerConsent,
  onDismissSignInCard,
  onDone,
  onSnooze,
  onHeroDone,
  onHeroSnooze,
  onDelete,
  celebrationKey,
  emptyIllustrationStyle,
}: HomeScreenProps) => {
  const t = useT();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  const renderItem: ListRenderItem<HomeListItem> = ({ item }) =>
    item.type === 'header' ? (
      <SectionHeader title={t(`home.${item.key}`)} />
    ) : (
      <ReminderRowContainer
        item={item.item}
        isOverdue={item.isOverdue}
        showDay={item.showDay}
        isLast={item.isLast}
        onPress={openReminder}
        onDone={onDone}
        onSnooze={onSnooze}
        onDelete={onDelete}
      />
    );

  const header = (
    <View>
      <HomeHeaderContainer subtitle={subtitle} />
      {showConsentCard ? <DiagnosticsConsentCard onAnswer={onAnswerConsent} /> : null}
      {/* Switches to the Settings tab, which opens with Account at the top. */}
      {showSignInCard ? <SignInCard onSignIn={openSettings} onDismiss={onDismissSignInCard} /> : null}
      {/* Another card above takes room: fewer pins, so Next up stays above the fold on a small phone. */}
      <PinnedNotesCardContainer compact={showConsentCard || showSignInCard} />
      {nextUp ? (
        <NextUpCardContainer
          item={nextUp}
          onOpen={openReminder}
          onDone={onHeroDone}
          onSnooze={onHeroSnooze}
          onEdit={editReminder}
        />
      ) : null}
    </View>
  );

  return (
    <View style={[styles.fill, { backgroundColor: colors.background }]}>
      <FlashList {...NO_SCROLL_BARS}
        data={data}
        renderItem={renderItem}
        keyExtractor={homeKeyOf}
        getItemType={homeTypeOf}
        extraData={now}
        ListHeaderComponent={header}
        ListEmptyComponent={
          isEmpty ? (
            <EmptyState
              onAdd={addReminder}
              illustrationStyle={emptyIllustrationStyle}
              compact={showConsentCard || showSignInCard}
            />
          ) : null
        }
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={{
          paddingTop: insets.top + space.sm,
          paddingBottom: insets.bottom + 120,
          paddingHorizontal: space.lg,
        }}
      />
      {/* Solid strip behind the status bar so rows scrolling up never show through it. */}
      <View
        pointerEvents="none"
        testID="status-bar-backdrop"
        style={[styles.statusBackdrop, { height: insets.top, backgroundColor: colors.background }]}
      />
      {/* Inside the native tabs the bottom safe-area inset already includes the tab bar, so insets.bottom here
          (and the list's bottom padding) clear the bar with no extra constant. Measured on iPhone SE and 17. */}
      {isEmpty ? null : (
        <AddButtonContainer onPress={addReminder} style={[styles.fab, { bottom: insets.bottom + space.lg }]} />
      )}
      {/* Above everything, never taking a touch. */}
      <AllClearCelebrationContainer runKey={celebrationKey} />
      <SavedBannerContainer />
    </View>
  );
};
