import { Link, type Href } from 'expo-router';
import { Pressable } from 'react-native';

import { Text } from './text';

export function LinkText({
  href,
  children,
  replace,
}: {
  href: Href;
  children: string;
  replace?: boolean;
}) {
  return (
    <Link href={href} replace={replace} asChild>
      <Pressable accessibilityRole="link" hitSlop={8}>
        <Text variant="bodyStrong" color="primary" center>
          {children}
        </Text>
      </Pressable>
    </Link>
  );
}
