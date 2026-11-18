import { radii } from '@/theme';

/** Web: the browser's own player for a locally made (blob:) video. */
export function VideoPlayer({
  uri,
  aspectRatio,
  label,
}: {
  uri: string;
  aspectRatio: number;
  label: string;
}) {
  return (
    <video
      src={uri}
      controls
      autoPlay
      playsInline
      aria-label={label}
      style={{
        width: '100%',
        maxHeight: '72vh',
        aspectRatio: String(aspectRatio),
        objectFit: 'contain',
        background: '#170d18',
        borderRadius: radii.lg,
        display: 'block',
      }}
    />
  );
}
