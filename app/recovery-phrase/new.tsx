import { useRouter } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { t } from '@/i18n';
import { useTheme } from '@/theme/useTheme';
import { AppText } from '@/ui/AppText';
import { ModalHeader } from '@/ui/ModalHeader';
import { PhraseWords } from '@/ui/PhraseWords';
import { PrimaryButton } from '@/ui/PrimaryButton';
import { useRecoveryPhraseSetup } from '@/ui/recoveryPhraseSetup';

/** Step 1: the new words, to write down. */
export default function NewPhraseScreen() {
  const theme = useTheme();
  const router = useRouter();
  const { phrase, stop } = useRecoveryPhraseSetup();
  return (
    <SafeAreaView
      testID="phrase-screen"
      style={[styles.fill, { backgroundColor: theme.colors.background }]}
    >
      <View style={{ paddingHorizontal: theme.size.screenPadding }}>
        <ModalHeader onClose={stop} />
      </View>
      <ScrollView
        style={styles.fill}
        contentContainerStyle={{
          paddingHorizontal: theme.size.screenPadding,
          paddingVertical: theme.space.lg,
          gap: theme.space.lg,
        }}
      >
        <AppText variant="title" accessibilityRole="header">
          {t('phrase.title')}
        </AppText>
        <AppText>{t('phrase.body')}</AppText>
        <PhraseWords phrase={phrase} />
        <AppText variant="callout" color="textSecondary">
          {t('phrase.advice')}
        </AppText>
      </ScrollView>
      <View style={{ paddingHorizontal: theme.space.lg, paddingVertical: theme.space.sm }}>
        <PrimaryButton
          testID="phrase-continue"
          label={t('phrase.written')}
          onPress={() => router.navigate('/recovery-phrase/confirm')}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
