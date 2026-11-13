import * as Clipboard from 'expo-clipboard';
import { useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { radii, spacing, useTheme } from '@/theme';

import { Button } from './button';
import { Text } from './text';

/** Displays a recovery code in large, unambiguous groups, with copy (and download on web). */
export function RecoveryCodeCard({ code }: { code: string }) {
  const { c } = useTheme();
  const [copied, setCopied] = useState(false);
  const groups = code.split('-');

  function download() {
    const text = `Limy recovery code\n\n${code}\n\nKeep this somewhere safe and private. It unlocks your diary if you forget your passphrase.\n`;
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'limy-recovery-code.txt';
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.primary }]}>
      <View
        style={styles.grid}
        accessible
        accessibilityLabel={`Recovery code: ${groups.join(', ')}`}
      >
        {groups.map((g, i) => (
          <Text key={i} variant="heading" selectable style={styles.group}>
            {g}
          </Text>
        ))}
      </View>
      <View style={{ gap: spacing.sm }}>
        <Button
          label={copied ? 'Copied ✓' : 'Copy code'}
          variant="secondary"
          onPress={async () => {
            await Clipboard.setStringAsync(code);
            setCopied(true);
          }}
        />
        {Platform.OS === 'web' ? (
          <Button label="Download as a text file" variant="secondary" onPress={download} />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 2,
    borderStyle: 'dashed',
    borderRadius: radii.lg,
    padding: spacing.lg,
    gap: spacing.lg,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.md },
  group: { fontFamily: 'monospace', letterSpacing: 2, minWidth: 64, textAlign: 'center' },
});
