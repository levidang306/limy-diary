import type { MemberAvatar } from '@limy/contracts';
import { Image } from 'expo-image';
import { memo, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useKeys } from '@/auth/keys-context';
import { useCouple } from '@/couple/couple-store';
import { getCrypto } from '@/lib/crypto';
import { loadAvatarUri } from '@/lib/photos';
import { fonts, radii, useTheme } from '@/theme';

import { Text } from './text';

const ExpoImage = Image as unknown as React.ComponentType<{
  source: { uri: string };
  style?: unknown;
  contentFit?: 'cover' | 'contain';
  accessibilityLabel?: string;
  transition?: number;
}>;

const initialOf = (name?: string | null) => (name ?? '?').trim().slice(0, 1).toUpperCase() || '?';

/**
 * Renders a member's encrypted portrait (decrypted on-device with UMK for self or CSK for partner),
 * falling back to an editorial serif monogram when no portrait is set.
 */
export const CoupleAvatar = memo(function CoupleAvatar({
  name,
  avatar,
  size = 68,
  tint = 'primary',
  dashed = false,
}: {
  name?: string | null;
  avatar?: MemberAvatar | null;
  size?: number;
  tint?: 'primary' | 'muted';
  dashed?: boolean;
}) {
  const { c } = useTheme();
  const { umk } = useKeys();
  const { csk } = useCouple();
  const [uri, setUri] = useState<string | null>(null);

  const wrappingKey = avatar?.keyScope === 'SHARED' ? csk : umk;

  useEffect(() => {
    if (!avatar || !wrappingKey) {
      setUri(null);
      return;
    }
    let cancelled = false;
    getCrypto()
      .then((crypto) => loadAvatarUri(crypto, wrappingKey, avatar, 'avatar-thumb'))
      .then(
        (u) => !cancelled && setUri(u),
        () => !cancelled && setUri(null),
      );
    return () => {
      cancelled = true;
    };
  }, [avatar, wrappingKey]);

  const bg = dashed ? 'transparent' : tint === 'primary' ? c.primarySoft : c.surfaceMuted;

  return (
    <View
      style={[
        styles.ring,
        {
          width: size,
          height: size,
          borderRadius: radii.pill,
          backgroundColor: bg,
          borderColor: dashed ? c.accent : c.border,
          borderWidth: dashed ? 1.5 : 1,
          borderStyle: dashed ? 'dashed' : 'solid',
        },
      ]}
    >
      {uri ? (
        <ExpoImage
          source={{ uri }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          accessibilityLabel={name ?? 'Avatar'}
          transition={160}
        />
      ) : (
        <Text
          style={{
            fontFamily: fonts.serif,
            fontSize: Math.round(size * 0.38),
            lineHeight: Math.round(size * 0.44),
            color: dashed ? c.accent : tint === 'primary' ? c.primary : c.text,
          }}
        >
          {dashed ? '?' : initialOf(name)}
        </Text>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  ring: {
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
