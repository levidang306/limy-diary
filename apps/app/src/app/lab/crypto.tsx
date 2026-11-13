import { BENCH_COSTS, createLimyCrypto, DEFAULT_KDF, type BenchResult } from '@limy/crypto';
import { runVectors, type VectorResult } from '@limy/crypto/vectors';
import * as Device from 'expo-device';
import { useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Screen } from '@/components/screen';
import { Text } from '@/components/text';
import { loadSodium, sodiumBackend } from '@/lib/sodium';
import { spacing } from '@/theme';

const now = () => performance.now();
/** Let the spinner paint before running blocking crypto on the JS thread. */
const nextFrame = () => new Promise((r) => setTimeout(r, 50));

interface LabReport {
  loadMs: number;
  vectors: VectorResult[];
  bench: BenchResult[];
  unlockMs: number;
}

/**
 * M0 spike: proves @limy/crypto produces identical results on this platform and measures
 * Argon2id cost so we can pick final KDF parameters (ENCRYPTION.md §5, §11).
 */
export default function CryptoLab() {
  const [report, setReport] = useState<LabReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);

  async function run(includeHeavy: boolean) {
    setRunning(true);
    setError(null);
    setReport(null);
    await nextFrame();
    try {
      const t0 = now();
      const sodium = await loadSodium();
      const loadMs = now() - t0;
      const vectors = runVectors(sodium, now);
      await nextFrame();
      const crypto = createLimyCrypto(sodium);
      const bench = crypto.benchmarkArgon2id(
        includeHeavy ? BENCH_COSTS : BENCH_COSTS.slice(0, 3),
        3,
        now,
      );
      await nextFrame();
      // Full onboarding + unlock round-trip at the default cost.
      const setup = crypto.setupUserKeys('lab-user', 'a lab passphrase', DEFAULT_KDF);
      const t1 = now();
      crypto.unlockWithPassphrase(
        'lab-user',
        'a lab passphrase',
        setup.upload.kdf,
        setup.upload.umkWrappedByPass,
        1,
      );
      const unlockMs = now() - t1;
      setReport({ loadMs, vectors, bench, unlockMs });
    } catch (e) {
      setError(e instanceof Error ? `${e.name}: ${e.message}` : String(e));
    } finally {
      setRunning(false);
    }
  }

  const allOk = report?.vectors.every((v) => v.ok);

  return (
    <Screen title="Crypto lab" subtitle="Self-test and Argon2id benchmark for this device">
      <Card muted>
        <Text variant="label" color="textMuted">
          DEVICE
        </Text>
        <Text selectable>
          {Platform.OS} · {Device.modelName ?? 'unknown model'} · {Device.osName} {Device.osVersion}
          {Device.totalMemory
            ? ` · ${Math.round(Device.totalMemory / 1024 / 1024 / 1024)} GB RAM`
            : ''}
        </Text>
        <Text variant="caption" color="textMuted" selectable>
          Backend: {sodiumBackend}
        </Text>
      </Card>

      <View style={{ gap: spacing.sm }}>
        <Button label="Run self-test + benchmark" onPress={() => run(false)} loading={running} />
        <Button
          label="Include 256 MiB preset (may be slow)"
          variant="secondary"
          onPress={() => run(true)}
          disabled={running}
        />
      </View>

      {error ? (
        <Card>
          <Text color="danger" selectable>
            {error}
          </Text>
        </Card>
      ) : null}

      {report ? (
        <>
          <Card>
            <Text variant="heading" color={allOk ? 'success' : 'danger'} testID="lab-status">
              {allOk ? '✓ All vectors match' : '✗ Vector mismatch'}
            </Text>
            <Text variant="caption" color="textMuted">
              libsodium ready in {report.loadMs.toFixed(0)} ms
            </Text>
            {report.vectors.map((v) => (
              <View key={v.name} style={styles.line}>
                <Text style={{ flex: 1 }}>
                  {v.ok ? '✓' : '✗'} {v.name}
                </Text>
                <Text color="textMuted">{v.ms.toFixed(0)} ms</Text>
                {!v.ok ? (
                  <Text variant="caption" color="danger" selectable style={{ width: '100%' }}>
                    got {v.actual.slice(0, 48)}…
                  </Text>
                ) : null}
              </View>
            ))}
          </Card>
          <Card>
            <Text variant="heading">Argon2id</Text>
            {report.bench.map((b) => (
              <View key={b.label} style={styles.line}>
                <Text style={{ flex: 1 }}>{b.label}</Text>
                <Text color="textMuted" selectable>
                  {b.meanMs.toFixed(0)} ms (min {b.minMs.toFixed(0)})
                </Text>
              </View>
            ))}
            <Text variant="caption" color="textMuted" selectable>
              Unlock with default cost ({DEFAULT_KDF.opsLimit} ×{' '}
              {DEFAULT_KDF.memLimit / 1024 / 1024} MiB): {report.unlockMs.toFixed(0)} ms
            </Text>
          </Card>
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  line: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: 2,
  },
});
