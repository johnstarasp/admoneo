import type { IconSpec } from '@/components/icons';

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
  baby: { ios: 'figure.and.child.holdinghands', android: 'child_care' },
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
