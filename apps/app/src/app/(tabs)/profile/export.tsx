import { EmptyState } from '@/components/empty-state';
import { Screen } from '@/components/screen';

export default function ExportScreen() {
  return (
    <Screen title="Export our journey" subtitle="A memory book, made on your device">
      <EmptyState
        emoji="📚"
        title="Your book will live here"
        body="Choose a period, a template and a cover message — Limy lays out your entries and photos as a PDF. Coming in Milestone 8."
      />
    </Screen>
  );
}
