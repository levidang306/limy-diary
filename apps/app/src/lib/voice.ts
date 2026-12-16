import { MAX_VOICE_DURATION_MS } from '@limy/contracts';
import { Platform } from 'react-native';

export interface RecordedVoice {
  bytes: Uint8Array;
  durationMs: number;
  mimeType: string;
  previewUrl: string;
}

export interface VoiceRecorderSession {
  stop: () => Promise<RecordedVoice>;
  cancel: () => void;
}

/** Format milliseconds as crisp tabular mm:ss (e.g. "0:42", "1:58"). */
export function formatDuration(ms: number): string {
  const totalSec = Math.max(0, Math.round(ms / 1000));
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${min}:${String(sec).padStart(2, '0')}`;
}

export function isVoiceRecordingSupported(): boolean {
  if (Platform.OS !== 'web') return false;
  return (
    typeof navigator !== 'undefined' &&
    !!navigator.mediaDevices?.getUserMedia &&
    typeof MediaRecorder !== 'undefined'
  );
}

/**
 * Start recording an audio clip in the browser using MediaRecorder.
 * Automatically caps at MAX_VOICE_DURATION_MS (2 minutes).
 */
export async function startVoiceRecording(
  onAutoStop?: (voice: RecordedVoice) => void,
): Promise<VoiceRecorderSession> {
  if (!isVoiceRecordingSupported()) {
    throw new Error('Voice recording is not supported on this device');
  }
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const preferredMime = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm'].find(
    (m) => typeof MediaRecorder.isTypeSupported === 'function' && MediaRecorder.isTypeSupported(m),
  );
  const recorder = preferredMime
    ? new MediaRecorder(stream, { mimeType: preferredMime })
    : new MediaRecorder(stream);

  const chunks: Blob[] = [];
  const startedAt = Date.now();
  let cancelled = false;
  let resolved = false;
  let resolveStop!: (v: RecordedVoice) => void;
  let rejectStop!: (err: Error) => void;
  const stoppedPromise = new Promise<RecordedVoice>((res, rej) => {
    resolveStop = res;
    rejectStop = rej;
  });

  const cleanup = () => {
    clearTimeout(maxTimer);
    stream.getTracks().forEach((t) => t.stop());
  };

  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  recorder.onstop = async () => {
    cleanup();
    if (cancelled || resolved) return;
    resolved = true;
    try {
      const mimeType = recorder.mimeType || preferredMime || 'audio/webm';
      const blob = new Blob(chunks, { type: mimeType });
      const bytes = new Uint8Array(await blob.arrayBuffer());
      const durationMs = Math.min(MAX_VOICE_DURATION_MS, Math.max(500, Date.now() - startedAt));
      const previewUrl = URL.createObjectURL(blob);
      const voice: RecordedVoice = { bytes, durationMs, mimeType, previewUrl };
      resolveStop(voice);
    } catch (err) {
      rejectStop(err instanceof Error ? err : new Error('Could not finish recording'));
    }
  };

  const maxTimer = setTimeout(() => {
    if (recorder.state === 'recording') {
      recorder.stop();
      stoppedPromise.then((v) => onAutoStop?.(v)).catch(() => {});
    }
  }, MAX_VOICE_DURATION_MS);

  recorder.start(250);

  return {
    stop: () => {
      if (recorder.state === 'recording') recorder.stop();
      return stoppedPromise;
    },
    cancel: () => {
      cancelled = true;
      if (recorder.state === 'recording') recorder.stop();
      else cleanup();
    },
  };
}
