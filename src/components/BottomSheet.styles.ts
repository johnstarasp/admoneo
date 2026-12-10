import { StyleSheet } from 'react-native';

import { radii, space } from '@/theme';

import { SHEET_HANDLE_HEIGHT, SHEET_HANDLE_WIDTH, SHEET_MAX_HEIGHT } from './constants';

export const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    maxHeight: SHEET_MAX_HEIGHT,
    borderTopLeftRadius: radii.lg,
    borderTopRightRadius: radii.lg,
    overflow: 'hidden',
  },
  // Lets the list shrink (and scroll) once the sheet is at its cap.
  safe: { flexShrink: 1 },
  handle: {
    alignSelf: 'center',
    width: SHEET_HANDLE_WIDTH,
    height: SHEET_HANDLE_HEIGHT,
    borderRadius: SHEET_HANDLE_HEIGHT / 2,
    marginTop: space.sm,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
  },
  title: { flexShrink: 1 },
  action: { justifyContent: 'center', alignItems: 'flex-end' },
});
