import { Pressable, StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme/useTheme';

import { AppText } from './AppText';

interface ScreenMessageProps {
  title: string;
  body?: string;
  action?: { label: string; onPress: () => void };
}

/** Empty and error states that fill a screen: text only, centred (DESIGN §9 Empty state). */
export function ScreenMessage({ title, body, action }: ScreenMessageProps) {
  const theme = useTheme();
  return (
    <View style={[styles.message, { padding: theme.space.xl, gap: theme.space.md }]}>
      <AppText variant="heading" style={styles.centred}>
        {title}
      </AppText>
      {body ? (
        <AppText variant="callout" color="textSecondary" style={styles.centred}>
          {body}
        </AppText>
      ) : null}
      {action ? (
        <Pressable
          accessibilityRole="button"
          onPress={action.onPress}
          style={{ minHeight: theme.size.minTapTarget, justifyContent: 'center' }}
        >
          <AppText variant="bodyStrong" color="accentText">
            {action.label}
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  message: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  centred: { textAlign: 'center' },
});
