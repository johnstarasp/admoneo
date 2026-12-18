import type { IconName, IconSpec } from '@/components/icons';
import type { ChecklistItem, NoteKind } from '@/domain/notes';
import { ACTION_WIDTH } from '@/features/home/components/constants';
import type { NoteMenuActionKey } from './note-menu';
import { space } from '@/theme';

/** Icons a category can use, keyed by the string stored on the category. */
export const CATEGORY_ICONS: Record<string, IconSpec> = {
  note: { ios: 'note.text', android: 'sticky_note_2' },
  cart: { ios: 'cart.fill', android: 'shopping_cart' },
  person: { ios: 'person.fill', android: 'person' },
  briefcase: { ios: 'briefcase.fill', android: 'work' },
  lightbulb: { ios: 'lightbulb.fill', android: 'lightbulb' },
  home: { ios: 'house.fill', android: 'home' },
  heart: { ios: 'heart.fill', android: 'favorite' },
  star: { ios: 'star.fill', android: 'star' },
  book: { ios: 'book.fill', android: 'menu_book' },
  gift: { ios: 'gift.fill', android: 'redeem' },
  car: { ios: 'car.fill', android: 'directions_car' },
  plane: { ios: 'airplane', android: 'flight' },
  pill: { ios: 'pills.fill', android: 'medication' },
  dumbbell: { ios: 'dumbbell.fill', android: 'fitness_center' },
  paw: { ios: 'pawprint.fill', android: 'pets' },
  music: { ios: 'music.note', android: 'music_note' },
  camera: { ios: 'camera.fill', android: 'photo_camera' },
  wrench: { ios: 'wrench.fill', android: 'build' },
  money: { ios: 'banknote.fill', android: 'payments' },
  calendar: { ios: 'calendar', android: 'calendar_today' },
  school: { ios: 'graduationcap.fill', android: 'school' },
  bag: { ios: 'bag.fill', android: 'shopping_bag' },
  leaf: { ios: 'leaf.fill', android: 'eco' },
  coffee: { ios: 'cup.and.saucer.fill', android: 'local_cafe' },
  food: { ios: 'fork.knife', android: 'restaurant' },
  baby: { ios: 'face.smiling', android: 'child_care' },
  phone: { ios: 'phone.fill', android: 'call' },
  game: { ios: 'gamecontroller.fill', android: 'sports_esports' },
  flag: { ios: 'flag.fill', android: 'flag' },
  tag: { ios: 'tag', android: 'sell' },
  globe: { ios: 'globe', android: 'public' },
  key: { ios: 'key.fill', android: 'key' },
  paint: { ios: 'paintbrush.fill', android: 'brush' },
  laptop: { ios: 'laptopcomputer', android: 'laptop' },
  bell: { ios: 'bell.fill', android: 'notifications' },
  cake: { ios: 'birthday.cake.fill', android: 'cake' },
  ticket: { ios: 'ticket.fill', android: 'confirmation_number' },
  umbrella: { ios: 'umbrella.fill', android: 'umbrella' },
  bike: { ios: 'bicycle', android: 'pedal_bike' },
};

export const FALLBACK_CATEGORY_ICON = 'tag';

export const categoryIconSpec = (key: string): IconSpec =>
  CATEGORY_ICONS[key] ?? CATEGORY_ICONS[FALLBACK_CATEGORY_ICON];

/** The Notes sort choices, in the sort sheet's order, with their label keys. */
export const SORT_OPTIONS = [
  { value: 'manual', labelKey: 'notes.sortManual' },
  { value: 'newest', labelKey: 'notes.sortNewest' },
  { value: 'oldest', labelKey: 'notes.sortOldest' },
] as const;

/** A note row's title wraps to this many lines (more with large text, instead of cutting it short). */
export const NOTE_TITLE_LINES = 2;
export const NOTE_TITLE_LINES_LARGE = 3;
/** The category colour bar on a row's leading edge, in points. */
export const CATEGORY_BAR_WIDTH = 4;
/** Category icons on rows and the filter button, in points at the default text size. */
export const ROW_ICON_SIZE = 16;
/** The drag handle's glyph, in points. */
export const DRAG_ICON_SIZE = 20;

/** Section header label keys for the Notes list. */
export const SECTION_TITLE_KEYS = { pinned: 'notes.pinned', others: 'notes.others' } as const;
/** Extra room below the last note so the floating + never covers it. */
export const FAB_CLEARANCE = 96;
/** My order's list draws this many rows first: a screenful on a tall phone at the default text size. */
export const MANUAL_LIST_INITIAL_ROWS = 12;
/**
 * My order's list keeps rows drawn this many screens around the visible one (FlatList windowSize; 21 is its
 * default). A lifted row must stay drawn while the list auto-scrolls away from where it started.
 */
export const MANUAL_LIST_WINDOW_SIZE = 21;
/** How long the drag handle is held before the row lifts, in ms. */
export const DRAG_DELAY_MS = 150;
/**
 * A reorderable list's pan (which moves the lifted row) only starts in this strip along the rows' right edge,
 * where the handles are, so a swipe or a long press anywhere else on a row stays the page's / the row's.
 * Covers the handle at the largest text size (padding 2 × 12 + icon 20 × 2).
 */
export const DRAG_HANDLE_STRIP_WIDTH = 64;
/** The header sort button's glyph, in points. */
export const SORT_ICON_SIZE = 20;

/**
 * A note row's swipe: how stiff it feels, and how far it must go to stay open on Pin (right) or on Archive / Delete
 * (left). A swipe only reveals its actions; a tap on one does it.
 */
export const NOTE_SWIPE_FRICTION = 1.6;
export const NOTE_PIN_SWIPE_THRESHOLD = ACTION_WIDTH * 0.6;
export const NOTE_ACTIONS_SWIPE_THRESHOLD = ACTION_WIDTH * 0.6;
/**
 * The room the swipe actions take behind a row: Pin on the left, Archive + Delete on the right. Until a row's first
 * swipe only this empty room is drawn (the swipe measures it as the pan starts), so a long list mounts fast.
 */
export const NOTE_PIN_ACTION_WIDTH = ACTION_WIDTH;
export const NOTE_SWIPE_ACTIONS_WIDTH = ACTION_WIDTH * 2;

/** A note row's Move up / down accessibility actions (VoiceOver / TalkBack rotor), by action name. */
export const ROW_ACTIONS = { up: 'moveUp', down: 'moveDown' } as const;

/** The note actions sheet's icons: the same as the row's swipe actions. */
export const NOTE_MENU_ICONS = {
  select: 'select',
  pin: 'pin',
  unpin: 'pin-slash',
  makeReminder: 'alarm',
  archive: 'archive',
  unarchive: 'unarchive',
  delete: 'trash',
} as const satisfies Record<NoteMenuActionKey, IconName>;

/** The editor saves this long after the last keystroke, in ms. */
export const AUTOSAVE_DELAY_MS = 500;
/** The editor's field limits, in characters. */
export const NOTE_TITLE_MAX_LENGTH = 200;
export const NOTE_BODY_MAX_LENGTH = 10000;
/** The editor's category dot and icon, and the bottom action icons, in points. */
export const CATEGORY_DOT_SIZE = 12;
export const EDITOR_CATEGORY_ICON_SIZE = 18;
export const EDITOR_ACTION_ICON_SIZE = 22;
/** The editor action labels shrink to this share of their size before a long word ("Ξεκαρφίτσωμα") would split. */
export const EDITOR_ACTION_LABEL_MIN_SCALE = 0.5;
/** A note without items (a text note, or one still loading): one shared list, so it never reads as changed. */
export const EMPTY_ITEMS: ChecklistItem[] = [];
/** A checklist item's accessibility actions (VoiceOver / TalkBack rotor), by action name. */
export const ITEM_ACTIONS = { up: 'moveUp', down: 'moveDown', delete: 'delete' } as const;
/** A checklist item's box, and the header More glyph, in points at the default text size. */
export const CHECKBOX_ICON_SIZE = 22;
export const MORE_ICON_SIZE = 22;
/** A requested item focus waits up to this many frames for the item's field to mount. */
export const FOCUS_RETRY_FRAMES = 10;
/** A note's Reminders section: each reminder state's label key and colour. */
export const NOTE_REMINDER_STATE_LABELS = {
  upcoming: 'notes.reminderUpcoming',
  done: 'notes.reminderDone',
  missed: 'notes.reminderMissed',
  stopped: 'notes.reminderStopped',
  none: 'notes.reminderNone',
} as const;
export const NOTE_REMINDER_STATE_COLORS = {
  upcoming: 'tint',
  done: 'done',
  missed: 'overdue',
  stopped: 'textMuted',
  none: 'textMuted',
} as const;

/** Space kept between the focused field (title, body or a checklist item) and the top of the keyboard, in points. */
export const NOTE_KEYBOARD_OFFSET = 24;

/**
 * After a Return on a checklist item, keys typed on that item before focus reaches the new item move to the new
 * item, for at most this long (ms).
 */
export const RETURN_CARRY_MS = 1000;

/** Space between the filter button (the end of the list header) and the first note. */
export const FILTER_LIST_GAP = space.md;
/** The filter button's glyphs (category icon, chevron), and the filter sheet's row icons, in points. */
export const FILTER_ICON_SIZE = 16;
export const FILTER_OPTION_ICON_SIZE = 20;
/** The filter button's label takes this many lines (more with large text, instead of cutting it short). */
export const FILTER_LABEL_LINES = 1;
export const FILTER_LABEL_LINES_LARGE = 2;
/** From this many ticked filters the button says "3 filters" instead of listing names. */
export const FILTER_LABEL_NAMES_MAX = 2;

/** A header text button that cannot be pressed yet (Save on an empty new note). */
export const HEADER_BUTTON_DISABLED_OPACITY = 0.45;
/** Cancel and Save in a new note's header stop growing here: at the biggest text size in Greek, Save did not fit beside Cancel and More and vanished. */
export const HEADER_TEXT_MAX_FONT_SCALE = 1.3;

/** The editor's More sheet: Convert's icon, by the note's current kind (what it converts to). */
export const NOTE_CONVERT_ICONS = { text: 'checkbox-checked', checklist: 'note' } as const satisfies Record<NoteKind, IconName>;

/** A just-ticked item: its strike-through sweeps across in this long while the row fades in from this opacity. */
export const STRIKE_SWEEP_MS = 240;
export const TICK_FADE_FROM = 0.45;
export const TICK_FADE_MS = 300;
/** The swept line's thickness, in points (close to the font's own strike-through). */
export const STRIKE_THICKNESS = 1.5;
