import { t } from '@/i18n';

import { AppText } from './AppText';
import { PhraseWords } from './PhraseWords';

/** A Recovery phrase, with what it is for and how to keep it. */
export function PhraseSheet({ phrase }: { phrase: string }) {
  return (
    <>
      <AppText>{t('phrase.body')}</AppText>
      <PhraseWords phrase={phrase} />
      <AppText variant="callout" color="textSecondary">
        {t('phrase.advice')}
      </AppText>
    </>
  );
}
