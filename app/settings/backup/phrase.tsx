import { Stack, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppState, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { t } from '@/i18n';
import { getPhraseToShow, setPhraseToShow } from '@/settings/phraseToShow';
import { useTheme } from '@/theme/useTheme';
import { AppCover } from '@/ui/AppCover';
import { PhraseSheet } from '@/ui/PhraseSheet';
import { useHeaderOptions } from '@/ui/useHeaderOptions';
import { usePrivateScreen } from '@/ui/usePrivateScreen';

/**
 * Settings → Backup → View recovery phrase. Backup asks for the passcode and hands over the
 * phrase; without one, or once the app has been in the background, this goes back there.
 */
export default function ViewPhraseScreen() {
  const { colors, size, space } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const headerOptions = useHeaderOptions();
  const covered = usePrivateScreen();
  const [phrase, setPhrase] = useState(getPhraseToShow);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') setPhrase(null);
    });
    return () => {
      sub.remove();
      setPhraseToShow(null);
    };
  }, []);

  useEffect(() => {
    if (phrase === null) router.dismissTo('/settings/backup');
  }, [phrase, router]);

  return (
    <View testID="view-phrase-screen" style={[styles.fill, { backgroundColor: colors.background }]}>
      <Stack.Screen options={{ ...headerOptions, title: t('phrase.title') }} />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{
          paddingHorizontal: size.screenPadding,
          paddingTop: space.lg,
          paddingBottom: space.xl + (Platform.OS === 'ios' ? 0 : insets.bottom),
          gap: space.lg,
        }}
      >
        {phrase === null ? null : <PhraseSheet phrase={phrase} />}
      </ScrollView>
      {covered ? <AppCover /> : null}
    </View>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
