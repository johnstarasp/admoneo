import { View } from 'react-native';

import { Card } from '@/components/Card';
import { Icon } from '@/components/Icon';
import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import type { CategoryColor } from '@/domain/notes';
import { useT } from '@/i18n';
import { useTheme } from '@/theme';
import { categoryColor } from '@/theme/category-colors';

import { PINNED_ICON } from './constants';
import { styles } from './PinnedNotesCard.styles';

export type PinnedNoteItem = { id: string; title: string; color: CategoryColor };

type PinnedNotesCardProps = {
  notes: PinnedNoteItem[];
  showSeeAll: boolean;
  onOpen: (id: string) => void;
  onSeeAll: () => void;
};

/** Home's pinned notes: one line each, with the category's colour dot and a pin, and See all when more are pinned. */
export const PinnedNotesCard = ({ notes, showSeeAll, onOpen, onSeeAll }: PinnedNotesCardProps) => {
  const t = useT();
  const { scheme } = useTheme();
  return (
    <Card style={styles.card}>
      <View style={styles.header}>
        <Text variant="overline" color="textMuted" accessibilityRole="header" style={styles.label}>
          {t('home.pinnedNotes')}
        </Text>
        {showSeeAll ? (
          <Pressable onPress={onSeeAll} accessibilityLabel={t('home.seeAllNotes')} style={styles.seeAll}>
            <Text variant="callout" color="tint">
              {t('home.seeAllNotes')}
            </Text>
          </Pressable>
        ) : null}
      </View>
      {notes.map((note) => (
        <Pressable
          key={note.id}
          testID={`pinned-note-${note.id}`}
          onPress={() => onOpen(note.id)}
          accessibilityLabel={t('home.pinnedNoteA11y', { title: note.title })}
          style={styles.row}>
          <View
            testID={`pinned-color-${note.id}`}
            style={[styles.dot, { backgroundColor: categoryColor(note.color, scheme) }]}
          />
          <Text variant="headline" numberOfLines={1} style={styles.title}>
            {note.title}
          </Text>
          <Icon name="pin" size={PINNED_ICON} color="textMuted" />
        </Pressable>
      ))}
    </Card>
  );
};
