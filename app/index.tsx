import Ionicons from '@expo/vector-icons/Ionicons';
import { Stack, useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { t } from '@/i18n';
import { useTheme } from '@/theme/useTheme';
import { AppText } from '@/ui/AppText';
import { PrimaryButton } from '@/ui/PrimaryButton';
import { useHeaderOptions } from '@/ui/useHeaderOptions';

// Placeholder home with the Settings entry point: the Friend list and Upcoming arrive with
// #14. The dock's "Write about…" is the real primary action (docs/design/screens/01).
export default function HomeScreen() {
  const router = useRouter();
  const theme = useTheme();
  const headerOptions = useHeaderOptions();
  return (
    <SafeAreaView
      style={[styles.screen, { backgroundColor: theme.colors.background }]}
      edges={['bottom', 'left', 'right']}
      testID="home-screen"
    >
      <Stack.Screen
        options={{ ...headerOptions, title: t('app.name'), headerRight: () => <SettingsButton /> }}
      />
      <View style={styles.body}>
        <AppText>{t('home.placeholder')}</AppText>
      </View>
      <View style={{ paddingHorizontal: theme.space.lg, paddingBottom: theme.space.sm }}>
        <PrimaryButton
          testID="write-about"
          icon="create-outline"
          label={t('home.writeAbout')}
          onPress={() => router.push('/write')}
        />
      </View>
    </SafeAreaView>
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
  screen: { flex: 1 },
  body: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  button: { alignItems: 'center', justifyContent: 'center' },
});
