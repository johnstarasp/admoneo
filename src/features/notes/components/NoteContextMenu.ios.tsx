import { Button, ContextMenu, Host, RNHostView } from '@expo/ui/swift-ui';

import type { NoteContextMenuProps } from './note-context-menu-props';
import { styles } from './NoteContextMenu.styles';

/**
 * iOS: a long press lifts the row and shows the native (SwiftUI) context menu beside it. The host is sized by Yoga
 * like a View, and the row inside is held to its width (`boundedByHost`), so long titles wrap instead of overflowing.
 */
export const NoteContextMenu = ({ actions, children }: NoteContextMenuProps) => (
  <Host style={styles.host} ignoreSafeArea="all">
    <ContextMenu>
      <ContextMenu.Items>
        {actions.map((a) => (
          <Button
            key={a.key}
            label={a.label}
            systemImage={a.icon.ios}
            role={a.destructive ? 'destructive' : undefined}
            onPress={a.onPress}
          />
        ))}
      </ContextMenu.Items>
      <ContextMenu.Trigger>
        <RNHostView matchContents boundedByHost>
          {children}
        </RNHostView>
      </ContextMenu.Trigger>
    </ContextMenu>
  </Host>
);
