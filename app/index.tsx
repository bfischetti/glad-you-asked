import Ionicons from '@expo/vector-icons/Ionicons';
import { Stack, useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { t } from '@/i18n';
import { useTheme } from '@/theme/useTheme';
import { useHeaderOptions } from '@/ui/useHeaderOptions';

// Placeholder home screen with the Settings entry point; the real one is issue #14.
export default function HomeScreen() {
  const { colors, type } = useTheme();
  const headerOptions = useHeaderOptions();
  return (
    <>
      <Stack.Screen
        options={{ ...headerOptions, title: t('app.name'), headerRight: () => <SettingsButton /> }}
      />
      <View style={styles.container} testID="home-screen">
        <Text style={[type.body, { color: colors.text }]}>{t('home.placeholder')}</Text>
      </View>
    </>
  );
}

function SettingsButton() {
  const router = useRouter();
  const { colors, size } = useTheme();
  return (
    <Pressable
      testID="home-settings"
      accessibilityRole="button"
      accessibilityLabel={t('home.settings')}
      onPress={() => router.push('/settings')}
      android_ripple={{ color: colors.surfacePressed, borderless: true }}
      style={[styles.button, { width: size.minTapTarget, height: size.minTapTarget }]}
    >
      <Ionicons name="settings-outline" size={size.icon} color={colors.text} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  button: { alignItems: 'center', justifyContent: 'center' },
});
