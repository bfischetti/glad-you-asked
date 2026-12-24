import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { View } from 'react-native';

/**
 * An icon next to text that already says it. Hidden from screen readers, which would read
 * the icon font's glyph.
 */
export function DecorativeIcon(props: ComponentProps<typeof Ionicons>) {
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Ionicons {...props} />
    </View>
  );
}
