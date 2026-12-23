import { StyleSheet, Text, View } from 'react-native';

import { t } from '@/i18n';

// Placeholder home screen; the real one follows docs/design (issue #2).
export default function HomeScreen() {
  return (
    <View style={styles.container} testID="home-screen">
      <Text style={styles.title}>{t('app.name')}</Text>
      <Text style={styles.body}>{t('home.placeholder')}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 8 },
  title: { fontSize: 28, fontWeight: '600' },
  body: { fontSize: 17 },
});
