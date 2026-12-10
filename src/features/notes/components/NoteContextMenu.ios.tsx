import { Button, ContextMenu, Host, RNHostView } from '@expo/ui/swift-ui';

import type { NoteContextMenuProps } from './note-context-menu-props';
import { styles } from './NoteContextMenu.styles';

/** iOS: a long press lifts the row and shows the native (SwiftUI) context menu beside it. */
export const NoteContextMenu = ({ actions, children }: NoteContextMenuProps) => (
  <Host matchContents={{ vertical: true }} style={styles.host}>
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
        <RNHostView matchContents={{ vertical: true }}>{children}</RNHostView>
      </ContextMenu.Trigger>
    </ContextMenu>
  </Host>
);
