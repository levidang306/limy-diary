import { useState } from 'react';

import { EmptyState } from '@/components/empty-state';
import { Screen } from '@/components/screen';
import { Segmented } from '@/components/segmented';

export default function MemoriesScreen() {
  const [zoom, setZoom] = useState<'day' | 'month' | 'year'>('month');
  return (
    <Screen title="Memories" subtitle="Your story, day by day">
      <Segmented
        options={[
          { value: 'day', label: 'Day' },
          { value: 'month', label: 'Month' },
          { value: 'year', label: 'Year' },
        ]}
        value={zoom}
        onChange={setZoom}
      />
      <EmptyState
        emoji="🎞️"
        title="Your timeline is waiting"
        body="Every entry and photo you keep will gather here as a little polaroid wall."
      />
    </Screen>
  );
}
