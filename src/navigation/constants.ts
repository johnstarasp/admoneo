/** iOS draws stack header titles at a fixed 17 pt (bold system font) whatever the text size. */
export const IOS_HEADER_TITLE_SIZE = 17;
/** Android's toolbar title is 20 dp and does not follow the font scale either. */
export const ANDROID_HEADER_TITLE_SIZE = 20;

/** Bottom tabs in order: route name, label key, iOS SF Symbol (default / selected) and Android Material icon. */
export const TABS = [
  { name: 'index', labelKey: 'tabs.home', sf: { default: 'house', selected: 'house.fill' }, md: 'home' },
  { name: 'notes', labelKey: 'tabs.notes', sf: { default: 'note.text', selected: 'note.text' }, md: 'sticky_note_2' },
  { name: 'history', labelKey: 'tabs.history', sf: { default: 'clock.arrow.circlepath', selected: 'clock.arrow.circlepath' }, md: 'history' },
  { name: 'settings', labelKey: 'tabs.settings', sf: { default: 'gearshape', selected: 'gearshape.fill' }, md: 'settings' },
] as const;
