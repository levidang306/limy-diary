import { SymbolView } from 'expo-symbols';
import { memo } from 'react';

import { useTheme } from '@/theme';

const ICON_MAP = {
  home: { ios: 'house', web: 'home' },
  book: { ios: 'book.closed', web: 'menu_book' },
  heart: { ios: 'heart', web: 'favorite' },
  heartFilled: { ios: 'heart.fill', web: 'favorite' },
  sparkles: { ios: 'sparkles', web: 'auto_awesome' },
  calendar: { ios: 'calendar', web: 'calendar_today' },
  film: { ios: 'film', web: 'movie' },
  photo: { ios: 'photo.on.rectangle', web: 'photo_library' },
  mic: { ios: 'mic', web: 'mic' },
  stop: { ios: 'stop.circle.fill', web: 'stop_circle' },
  play: { ios: 'play.fill', web: 'play_arrow' },
  pause: { ios: 'pause.fill', web: 'pause' },
  lock: { ios: 'lock', web: 'lock' },
  unlock: { ios: 'lock.open', web: 'lock_open' },
  mail: { ios: 'envelope', web: 'mail' },
  mailOpen: { ios: 'envelope.open', web: 'drafts' },
  send: { ios: 'paperplane', web: 'send' },
  refresh: { ios: 'arrow.clockwise', web: 'refresh' },
  pin: { ios: 'pin', web: 'push_pin' },
  check: { ios: 'checkmark', web: 'check' },
  checkCircle: { ios: 'checkmark.circle.fill', web: 'check_circle' },
  circle: { ios: 'circle', web: 'radio_button_unchecked' },
  clock: { ios: 'clock', web: 'schedule' },
  search: { ios: 'magnifyingglass', web: 'search' },
  edit: { ios: 'pencil', web: 'edit' },
  camera: { ios: 'camera', web: 'photo_camera' },
  trash: { ios: 'trash', web: 'delete' },
  plus: { ios: 'plus', web: 'add' },
  close: { ios: 'xmark', web: 'close' },
  chevronRight: { ios: 'chevron.right', web: 'chevron_right' },
  users: { ios: 'person.2', web: 'group' },
  list: { ios: 'checklist', web: 'checklist' },
  mapPin: { ios: 'mappin.and.ellipse', web: 'location_on' },
  compass: { ios: 'safari', web: 'explore' },
  crown: { ios: 'crown', web: 'workspace_premium' },
  gift: { ios: 'gift', web: 'card_giftcard' },
  qrCode: { ios: 'qrcode', web: 'qr_code_2' },
  shuffle: { ios: 'shuffle', web: 'casino' },
  externalLink: { ios: 'arrow.up.right.square', web: 'open_in_new' },
} as const;

export type IconName = keyof typeof ICON_MAP;

export const Icon = memo(function Icon({
  name,
  size = 18,
  color,
}: {
  name: IconName;
  size?: number;
  color?: string;
}) {
  const { c } = useTheme();
  const mapped = ICON_MAP[name];
  return (
    <SymbolView
      aria-hidden
      name={{ ios: mapped.ios, android: mapped.web, web: mapped.web } as never}
      size={size}
      tintColor={color ?? c.textMuted}
    />
  );
});
