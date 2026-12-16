import { Link, Slot, usePathname, type Href } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { Text } from '@/components/text';
import { useI18n, type MessageKey } from '@/i18n';
import { webAria } from '@/lib/a11y';
import { breakpoints, radii, spacing, useTheme } from '@/theme';

type Item = { href: Href; label: MessageKey; icon: string; match: (p: string) => boolean };

/** Web navigation: Home · My Diary · Our Diary · Our Space · Memories · Export · Settings. */
const ITEMS: Item[] = [
  { href: '/', label: 'common.nav.home', icon: 'home', match: (p) => p === '/' },
  {
    href: '/diary',
    label: 'common.nav.myDiary',
    icon: 'menu_book',
    match: (p) => p.startsWith('/diary') && !p.startsWith('/diary/our'),
  },
  {
    href: '/diary/our',
    label: 'common.nav.ourDiary',
    icon: 'favorite',
    match: (p) => p.startsWith('/diary/our'),
  },
  {
    href: '/space',
    label: 'common.nav.space',
    icon: 'auto_awesome',
    match: (p) => p.startsWith('/space'),
  },
  {
    href: '/memories',
    label: 'common.nav.memories',
    icon: 'photo_library',
    match: (p) => p.startsWith('/memories'),
  },
  {
    href: '/profile/export',
    label: 'common.nav.export',
    icon: 'auto_stories',
    match: (p) => p.startsWith('/profile/export'),
  },
  {
    href: '/profile',
    label: 'common.nav.settings',
    icon: 'settings',
    match: (p) => p.startsWith('/profile') && !p.startsWith('/profile/export'),
  },
];

/** Narrow web (phone browsers): 5 thumb-ergonomic hubs (Write is 1 tap from Home & Diary). */
const MOBILE_ITEMS: Item[] = [
  ITEMS[0]!,
  {
    href: '/diary',
    label: 'common.nav.diary',
    icon: 'menu_book',
    match: (p) => p.startsWith('/diary'),
  },
  ITEMS[3]!,
  ITEMS[4]!,
  {
    href: '/profile',
    label: 'common.nav.profile',
    icon: 'account_circle',
    match: (p) => p.startsWith('/profile'),
  },
];

export default function WebTabsLayout() {
  const { width } = useWindowDimensions();
  const { c } = useTheme();
  const { t } = useI18n();
  const pathname = usePathname();
  const wide = width >= breakpoints.tablet;

  if (!wide) {
    return (
      <View style={{ flex: 1, backgroundColor: c.background }}>
        <View style={{ flex: 1 }} role="main">
          <Slot />
        </View>
        <View
          style={[styles.bottomBar, { backgroundColor: c.tabBar, borderTopColor: c.border }]}
          role="navigation"
          aria-label={t('common.nav.label')}
        >
          {MOBILE_ITEMS.map((item) => {
            const active = item.match(pathname);
            return (
              <Link key={item.label} href={item.href} asChild>
                <Pressable
                  style={{ flex: 1 }}
                  accessibilityRole="link"
                  aria-label={t(item.label)}
                  {...webAria({ current: active })}
                >
                  <View style={styles.bottomItem}>
                    <SymbolView
                      aria-hidden
                      name={{ web: item.icon } as never}
                      size={24}
                      tintColor={active ? c.primary : c.textMuted}
                    />
                    <Text variant="label" color={active ? 'primary' : 'textMuted'}>
                      {t(item.label)}
                    </Text>
                  </View>
                </Pressable>
              </Link>
            );
          })}
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.row, { backgroundColor: c.background }]}>
      <View
        style={[styles.sidebar, { backgroundColor: c.surface, borderRightColor: c.border }]}
        role="navigation"
        aria-label={t('common.nav.label')}
      >
        <Text variant="title" style={styles.brand} aria-hidden>
          {t('common.appName')}
        </Text>
        <Text
          variant="caption"
          color="textMuted"
          style={{ marginBottom: spacing.xl, paddingHorizontal: spacing.md }}
        >
          {t('common.tagline')}
        </Text>
        <Link href="/diary/write" asChild>
          <Pressable accessibilityRole="link" style={styles.writeWrap}>
            <View style={[styles.write, { backgroundColor: c.primary }]}>
              <SymbolView
                aria-hidden
                name={{ web: 'edit' } as never}
                size={18}
                tintColor={c.textInverse}
              />
              <Text variant="bodyStrong" style={{ color: c.textInverse }}>
                {t('common.nav.write')}
              </Text>
            </View>
          </Pressable>
        </Link>
        {ITEMS.map((item) => (
          <SidebarItem key={item.label} item={item} active={item.match(pathname)} />
        ))}
      </View>
      <View style={{ flex: 1 }} role="main">
        <Slot />
      </View>
    </View>
  );
}

/** `Link asChild` drops Pressable's function styles on web, so layout lives on an inner View. */
function SidebarItem({ item, active }: { item: Item; active: boolean }) {
  const { c } = useTheme();
  const { t } = useI18n();
  const [hovered, setHovered] = useState(false);
  return (
    <Link href={item.href} asChild>
      <Pressable
        accessibilityRole="link"
        aria-label={t(item.label)}
        {...webAria({ current: active })}
        onHoverIn={() => setHovered(true)}
        onHoverOut={() => setHovered(false)}
      >
        <View
          style={[
            styles.navItem,
            active
              ? { backgroundColor: c.primarySoft }
              : hovered
                ? { backgroundColor: c.surfaceMuted }
                : null,
          ]}
        >
          <SymbolView
            aria-hidden
            name={{ web: item.icon } as never}
            size={20}
            tintColor={active ? c.primary : c.textMuted}
          />
          <Text variant={active ? 'bodyStrong' : 'body'} color={active ? 'text' : 'textMuted'}>
            {t(item.label)}
          </Text>
        </View>
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  row: { flex: 1, flexDirection: 'row' },
  sidebar: {
    width: 248,
    paddingVertical: spacing.xl,
    paddingHorizontal: spacing.md,
    borderRightWidth: StyleSheet.hairlineWidth,
    gap: spacing.xs,
  },
  brand: { paddingHorizontal: spacing.md },
  writeWrap: { marginBottom: spacing.lg },
  write: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    minHeight: 44,
    borderRadius: radii.pill,
  },
  navItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm + 2,
    paddingHorizontal: spacing.md,
    borderRadius: radii.md,
  },
  bottomBar: {
    flexDirection: 'row',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingBottom: spacing.sm,
    paddingTop: spacing.xs,
  },
  bottomItem: { flex: 1, alignItems: 'center', paddingVertical: spacing.xs, gap: 2 },
});
