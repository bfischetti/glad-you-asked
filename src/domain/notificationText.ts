import type { t } from '@/i18n';

import type { ImportantDateKind } from './importantDate';

/** What a tap needs to open the right screen. */
export type NotificationData = MeetupNotificationData | DateNotificationData;

export interface MeetupNotificationData {
  readonly kind: 'before' | 'after';
  readonly meetupId: string;
}

export interface DateNotificationData {
  readonly kind: 'date';
  readonly friendId: string;
}

export interface NotificationContent {
  readonly body: string;
  readonly data: NotificationData;
}

/** The translator is passed in, so this module stays free of React and Expo. */
type Translator = typeof t;

// These inputs hold names, a time, a day flag and a count only. Never add Bullet or Note text: the
// result is shown on the lock screen.
export interface AfterNotificationInput {
  readonly meetupId: string;
  /** Every attendee's name, in the order they were added. */
  readonly names: readonly string[];
}

export interface BeforeNotificationInput extends AfterNotificationInput {
  /** The start of the Meetup, already formatted for the device locale and clock. */
  readonly time: string;
  /** True when the notification fires on the day before the Meetup, e.g. 22:30 for 00:30. */
  readonly startsTomorrow: boolean;
  /** Open Follow-ups across all attendees, Sensitive ones included. */
  readonly openFollowUps: number;
}

export function beforeNotification(
  { meetupId, names, time, startsTomorrow, openFollowUps }: BeforeNotificationInput,
  translate: Translator,
): NotificationContent {
  const params = { names: joinNames(names, translate), time };
  const body =
    openFollowUps === 0
      ? translate(startsTomorrow ? 'notif.beforeTomorrowNone' : 'notif.beforeNone', params)
      : translate(startsTomorrow ? 'notif.beforeTomorrow' : 'notif.before', {
          ...params,
          followups: translate(
            openFollowUps === 1 ? 'notif.followups_one' : 'notif.followups_other',
            { count: openFollowUps },
          ),
        });
  return { body, data: { kind: 'before', meetupId } };
}

export function afterNotification(
  { meetupId, names }: AfterNotificationInput,
  translate: Translator,
): NotificationContent {
  return {
    body: translate('notif.after', { names: joinNames(names, translate) }),
    data: { kind: 'after', meetupId },
  };
}

/**
 * The reminder of an Important date. It says "birthday" for a Birthday only: the label of any other
 * is what the owner wrote, so it must not come in here.
 */
export function dateNotification(
  {
    friendId,
    name,
    kind,
  }: { readonly friendId: string; readonly name: string; readonly kind: ImportantDateKind },
  translate: Translator,
): NotificationContent {
  return {
    body: translate(kind === 'birthday' ? 'notif.birthday' : 'notif.importantDate', { name }),
    data: { kind: 'date', friendId },
  };
}

/** At most two names, then "+N" for the rest. */
function joinNames(names: readonly string[], translate: Translator): string {
  const [a, b] = names;
  if (a === undefined) throw new Error('A Meetup notification needs at least one attendee');
  if (b === undefined) return a;
  if (names.length === 2) return translate('common.namesTwo', { a, b });
  return translate('common.namesMore', { a, b, count: names.length - 2 });
}
