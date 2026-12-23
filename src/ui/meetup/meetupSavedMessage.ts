import { t } from '@/i18n';
import type { ReminderOutcome } from '@/notifications/reminders';

/** What the snackbar says once a Meetup is saved, including what became of its reminders. */
export function meetupSavedMessage(outcome: ReminderOutcome): string {
  if (outcome === 'off') return t('snackbar.meetupSavedRemindersOff');
  if (outcome === 'failed') return t('snackbar.meetupSavedScheduleFailed');
  return t('snackbar.meetupSaved');
}
