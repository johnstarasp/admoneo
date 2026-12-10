import { DropdownMenu, DropdownMenuItem, Host, Icon, RNHostView, Text } from '@expo/ui/jetpack-compose';

import { useTheme } from '@/theme';

import { MENU_POPUP, NOTE_MENU_ICON_SIZE } from '../constants';
import type { NoteContextMenuProps } from './note-context-menu-props';
import { styles } from './NoteContextMenu.styles';

/** Android: a long press opens a Material (Jetpack Compose) menu anchored to the row. */
export const NoteContextMenu = ({ actions, open, onDismiss, children }: NoteContextMenuProps) => {
  const { colors, scheme } = useTheme();
  return (
    <Host matchContents={{ vertical: true }} colorScheme={scheme} seedColor={colors.tint} style={styles.host}>
      <DropdownMenu expanded={open} onDismissRequest={onDismiss} properties={MENU_POPUP}>
        <DropdownMenu.Trigger>
          <RNHostView matchContents={{ vertical: true }}>{children}</RNHostView>
        </DropdownMenu.Trigger>
        <DropdownMenu.Items>
          {actions.map((a) => (
            <DropdownMenuItem
              key={a.key}
              onClick={a.onPress}
              elementColors={a.destructive ? { textColor: colors.alarm, leadingIconColor: colors.alarm } : undefined}>
              <DropdownMenuItem.Text>
                <Text>{a.label}</Text>
              </DropdownMenuItem.Text>
              <DropdownMenuItem.LeadingIcon>
                <Icon source={a.icon.android} size={NOTE_MENU_ICON_SIZE} />
              </DropdownMenuItem.LeadingIcon>
            </DropdownMenuItem>
          ))}
        </DropdownMenu.Items>
      </DropdownMenu>
    </Host>
  );
};
