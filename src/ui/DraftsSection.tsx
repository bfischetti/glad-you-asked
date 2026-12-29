import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import type { DraftListItem } from '@/db/drafts';
import { t } from '@/i18n';
import { deviceFormatContext } from '@/i18n/device';
import { draftDetails } from '@/i18n/labels';
import { useTheme } from '@/theme/useTheme';

import { AppText } from './AppText';
import { RowSeparator } from './FriendRow';
import { TextButton } from './TextButton';

/** More than this many fold behind "Show all". */
const SHOWN_FOLDED = 3;

interface DraftsSectionProps {
  /** Changed last first. */
  drafts: readonly DraftListItem[];
  now: Date;
  onOpen: (draft: DraftListItem) => void;
}

/** The Drafts to continue, at the top of Home. Never any of their text, which may be Sensitive. */
export function DraftsSection({ drafts, now, onOpen }: DraftsSectionProps) {
  const theme = useTheme();
  const [showAll, setShowAll] = useState(false);
  const shown = showAll ? drafts : drafts.slice(0, SHOWN_FOLDED);
  return (
    <View
      style={{
        paddingHorizontal: theme.size.screenPadding,
        paddingTop: theme.space.lg,
        gap: theme.space.sm,
      }}
    >
      <AppText testID="heading-drafts" variant="heading" accessibilityRole="header">
        {t('home.drafts')}
      </AppText>
      <View
        style={[styles.card, { borderRadius: theme.radius.md, borderColor: theme.colors.border }]}
      >
        {shown.map((draft, index) => {
          const details = draftDetails(draft, drafts, now, deviceFormatContext());
          return (
            <View key={draft.id}>
              {index > 0 ? <RowSeparator /> : null}
              <Pressable
                testID={`draft-row-${index}`}
                accessibilityRole="button"
                accessibilityLabel={[draft.friend.name, ...details].join(', ')}
                accessibilityHint={t('home.draftHint')}
                onPress={() => onOpen(draft)}
                android_ripple={{ color: theme.colors.surfacePressed }}
                style={({ pressed }) => [
                  styles.row,
                  {
                    minHeight: theme.size.rowMinHeight,
                    paddingHorizontal: theme.space.lg,
                    paddingVertical: theme.space.md,
                    gap: theme.space.md,
                    backgroundColor:
                      Platform.OS === 'ios' && pressed
                        ? theme.colors.surfacePressed
                        : theme.colors.surface,
                  },
                ]}
              >
                <Ionicons
                  name="create-outline"
                  size={theme.size.icon}
                  color={theme.colors.textSecondary}
                />
                <View style={styles.text}>
                  <AppText variant="bodyStrong" numberOfLines={2}>
                    {draft.friend.name}
                  </AppText>
                  <AppText variant="callout" color="textSecondary">
                    {details.join(' · ')}
                  </AppText>
                </View>
              </Pressable>
            </View>
          );
        })}
      </View>
      {shown.length < drafts.length ? (
        <TextButton
          testID="show-all-drafts"
          label={t('home.showAllDrafts', { count: drafts.length })}
          onPress={() => setShowAll(true)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth },
  row: { flexDirection: 'row', alignItems: 'flex-start' },
  text: { flex: 1 },
});
