import { router } from 'expo-router';
import { Platform } from 'react-native';

import { EmptyState } from '@/components/empty-state';
import { Screen } from '@/components/screen';
import { Segmented } from '@/components/segmented';

export default function OurDiaryScreen() {
  return (
    <Screen title="Our Diary" subtitle="Shared between the two of you 💞">
      <Segmented
        options={[
          { value: 'mine', label: 'Mine' },
          { value: 'ours', label: 'Ours' },
        ]}
        value="ours"
        onChange={(v) => {
          if (v !== 'mine') return;
          if (Platform.OS !== 'web' && router.canGoBack()) router.back();
          else router.replace('/diary');
        }}
      />
      <EmptyState
        emoji="💌"
        title="No shared memories yet"
        body="Once your partner joins, memories you share appear here for both of you — with reactions and little notes."
      />
    </Screen>
  );
}
