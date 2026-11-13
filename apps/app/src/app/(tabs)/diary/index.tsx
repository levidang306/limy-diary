import { router } from 'expo-router';

import { EmptyState } from '@/components/empty-state';
import { Screen } from '@/components/screen';
import { Segmented } from '@/components/segmented';

export default function MyDiaryScreen() {
  return (
    <Screen title="My Diary" subtitle="Only you can read these 🔒">
      <Segmented
        options={[
          { value: 'mine', label: 'Mine' },
          { value: 'ours', label: 'Ours' },
        ]}
        value="mine"
        onChange={(v) => v === 'ours' && router.push('/diary/our')}
      />
      <EmptyState
        emoji="🌙"
        title="Your private pages"
        body="Write about your day, add photos and a mood. Entries are encrypted on this device before they leave it."
      />
    </Screen>
  );
}
