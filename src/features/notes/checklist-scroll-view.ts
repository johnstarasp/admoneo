import type { ComponentProps } from 'react';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { ScrollViewContainer } from 'react-native-reorderable-list';

/**
 * The editor's keyboard-aware scroll view, built on the reorderable list's ScrollViewContainer, so a checklist's
 * nested reorderable list can drag inside it (and auto-scroll it). ScrollViewContainer renders a Reanimated
 * ScrollView and passes the keyboard controller's props and ref through.
 */
export const ChecklistScrollView = ScrollViewContainer as unknown as NonNullable<
  ComponentProps<typeof KeyboardAwareScrollView>['ScrollViewComponent']
>;
