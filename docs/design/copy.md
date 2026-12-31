# Copy

Every user-facing string in M1, and in M2's Backup and App lock, with a suggested i18n key. Feeds `src/i18n/en`. Interpolation is written `{{name}}`; plurals use `_one` / `_other` suffixes (i18next convention; adapt mechanically if the i18n layer differs). Relative and absolute dates/times are **not** strings here: format them with `Intl` in the device locale and pass them in as `{{date}}`, `{{time}}`, `{{relative}}`.

Rules: sentence case, no exclamation marks, glossary terms only (CONTEXT.md), `…` and `“ ”` typographic characters.

## Common

| Key | English |
| --- | --- |
| `common.cancel` | Cancel |
| `common.save` | Save |
| `common.saveChanges` | Save changes |
| `common.delete` | Delete |
| `common.remove` | Remove |
| `common.discard` | Discard |
| `common.undo` | Undo |
| `common.tryAgain` | Try again |
| `common.goHome` | Go home |
| `common.close` | Close |
| `common.more` | More options |
| `common.today` | Today |
| `common.yesterday` | Yesterday |
| `common.tomorrow` | Tomorrow |
| `common.comingSoon` | Coming soon |
| `common.home` | Home |
| `common.namesTwo` | {{a}} and {{b}} |
| `common.namesMore` | {{a}}, {{b}} +{{count}} |

## Dates (patterns only; values come from Intl)

| Key | English |
| --- | --- |
| `date.spokeOn` | Spoke on {{date}} |
| `date.spokeOnChip` | Spoke on {{date}} |
| `date.done` | done {{date}} |
| `date.from` | from {{date}} |
| `date.inTouch` | in touch {{relative}} |
| `date.noNotesYet` | no notes yet |
| `date.inTouchNoNotes` | in touch {{relative}} · no notes yet |
| `date.overAYearAgo` | over a year ago |

`{{relative}}` examples: today, yesterday, 4 days ago, 3 weeks ago, 2 months ago; past 12 months use `date.overAYearAgo`. Use `Intl.RelativeTimeFormat` with `numeric: 'auto'` for the others.

## Home

| Key | English |
| --- | --- |
| `home.title` | Glad You Asked |
| `home.settings` | Settings |
| `home.upcoming` | Upcoming |
| `home.plan` | + Plan |
| `home.planA11y` | Plan a meetup |
| `home.planMeetup` | Plan a meetup |
| `home.showAllUpcoming` | Show all ({{count}}) |
| `home.drafts` | Continue writing |
| `home.draftFrom` | draft from {{relative}} |
| `home.draftSpokeOn` | spoke on {{date}} |
| `home.draftMeetup` | meetup on {{date}} |
| `home.draftEditing` | editing the note from {{date}} |
| `home.draftHint` | Continues writing |
| `home.showAllDrafts` | Show all ({{count}}) |
| `home.friends` | Friends |
| `home.showArchived` | Show archived ({{count}}) |
| `home.writeAbout` | Write about… |
| `home.empty.title` | Who did you talk to lately? |
| `home.empty.body` | Write a few lines about a friend while it's fresh. Next time you see them, it'll be here. |
| `home.empty.planInstead` | Plan a meetup instead |
| `home.error.title` | Couldn't open your notebook. |
| `home.error.body` | Something went wrong reading your notes on this phone. They haven't been deleted. |
| `home.meetupEdit` | Edit meetup |
| `home.meetupDelete` | Delete meetup |
| `snackbar.noteSaved` | Note saved |
| `snackbar.notesSaved_one` | {{count}} note saved |
| `snackbar.notesSaved_other` | {{count}} notes saved |

`{{relative}}` in `home.draftFrom` and `capture.draftFrom` is as for `date.inTouch`. The parts of a Draft row are joined with " · ".

## Write about…

| Key | English |
| --- | --- |
| `write.title` | Write about… |
| `write.searchPlaceholder` | Search or add a friend |
| `write.recent` | Recent |
| `write.add` | Add “{{name}}” |
| `write.addAnother` | Add another “{{name}}” |
| `write.archivedMatch` | “{{name}}” is archived · Unarchive |
| `write.noFriends` | Type a name to add your first friend. |
| `write.pickedA11y` | {{name}}, picked |
| `write.unpickA11y` | Remove {{name}} |
| `write.error.add` | Couldn't add {{name}}. Try again. |

`write.pickedA11y` and `write.unpickA11y` are for the Meetup form, where several Friends can be picked.

## Capture

| Key | English |
| --- | --- |
| `capture.prompt` | What do you remember about {{name}}? |
| `capture.counter` | {{index}} of {{total}} |
| `capture.counterA11y` | Friend {{index}} of {{total}} |
| `capture.skip` | Skip |
| `capture.next` | Next |
| `capture.save` | Save |
| `capture.placeholder` | What did you talk about? |
| `capture.draftFrom` | Draft from {{relative}} |
| `capture.leave.title` | Keep this as a draft? |
| `capture.leave.body` | You can finish it later from Home. |
| `capture.leave.editTitle` | Keep your changes as a draft? |
| `capture.leave.editBody` | You can finish them later from Home. The saved note stays as it was. |
| `capture.leave.keepDraft` | Keep draft |
| `capture.leave.discard` | Discard |
| `capture.leave.keepWriting` | Keep writing |
| `capture.deleteNote` | Delete note |
| `capture.error.save` | Couldn't save this note. Your text is still here. |
| `capture.error.draft` | Couldn't keep this draft. Your text is still here. |
| `snackbar.draftKept` | Draft kept |

The `capture.leave.*` texts replace `capture.discard.*`.

## Brief

| Key | English |
| --- | --- |
| `brief.menu.rename` | Rename |
| `brief.menu.archive` | Archive |
| `brief.menu.unarchive` | Unarchive |
| `brief.menu.delete` | Delete |
| `brief.followups` | Follow-ups |
| `brief.followupsEmpty` | Nothing to follow up. |
| `brief.relations` | Relations |
| `brief.addRelation` | + Add |
| `brief.addRelationA11y` | Add relation |
| `brief.relationsEmpty` | No relations yet. Add the people in {{name}}'s life you want to remember. |
| `brief.notes` | Notes |
| `brief.filterAll` | All |
| `brief.filterAllA11y` | All notes |
| `brief.filterTagA11y` | Notes tagged {{tag}} |
| `brief.notesEmpty` | No notes about {{name}} yet. |
| `brief.filterEmpty` | No notes tagged #{{tag}}. |
| `brief.showAll` | Show all |
| `brief.showMore` | Show more notes |
| `brief.addNote` | Add note |
| `brief.note.edit` | Edit note |
| `brief.note.delete` | Delete note |
| `brief.note.deleteTitle` | Delete this note? |
| `brief.note.deleteBody` | Its follow-ups go too. |
| `brief.note.deleteBodyDraft` | Its follow-ups and your draft go too. |
| `brief.note.spokeOnPlace` | Spoke on {{date}} · {{place}} |
| `brief.sensitiveA11y` | Sensitive: {{text}} |
| `brief.fadedA11y` | {{text}}, from {{date}} |
| `brief.archivedBanner` | {{name}} is archived. |
| `brief.notFound` | This friend isn't in your notebook any more. |
| `brief.error.load` | Couldn't load {{name}}'s brief. |
| `snackbar.followupDone` | Follow-up done |
| `snackbar.updateFailed` | Couldn't update. Try again. |

## Combined brief

| Key | English |
| --- | --- |
| `combined.title` | {{day}}, {{time}} |
| `combined.openBrief` | Brief |
| `combined.openBriefA11y` | Open {{name}}'s brief |
| `combined.openArchivedBriefA11y` | Open {{name}}'s brief, archived |
| `combined.followupA11y` | Follow-up: {{text}} |
| `combined.archived` | archived |
| `combined.meetupDeleted` | This meetup was deleted. |

## Relation edit

| Key | English |
| --- | --- |
| `relation.addTitle` | Add relation |
| `relation.editTitle` | Edit relation |
| `relation.subtitle` | in {{name}}'s life |
| `relation.name` | Name |
| `relation.relation` | How they relate |
| `relation.relationPlaceholder` | daughter, partner, boss… |
| `relation.note` | Note |
| `relation.notePlaceholder` | born 2022, loves climbing… |
| `relation.remove` | Remove relation |
| `relation.removeTitle` | Remove {{relation}} from {{friend}}'s relations? |
| `relation.discardTitle` | Discard changes? |
| `relation.keepEditing` | Keep editing |
| `relation.error.save` | Couldn't save. Try again. |

## Important dates

`{{date}}`, `{{leapDay}}` and `{{dayBefore}}` are a day and month. `{{month}}` is a month's full name, with the year if there is one. `{{min}}` and `{{max}}` are passed as text, so they get no thousands separator. Discarding uses `relation.discardTitle` and `relation.keepEditing`; reminders that are off use `meetup.remindersOff`.

| Key | English |
| --- | --- |
| `dates.today` | today |
| `dates.tomorrow` | tomorrow |
| `dates.inDays_other` | in {{count}} days |
| `dates.turns` | turns {{count}} |
| `dates.years_one` | {{count}} year |
| `dates.years_other` | {{count}} years |
| `dates.title` | Important dates |
| `dates.add` | + Add |
| `dates.addA11y` | Add important date |
| `dates.empty` | No important dates yet. Add {{name}}'s birthday to get a reminder on the day. |
| `dates.birthday` | Birthday |
| `dates.birthdayOf` | {{name}}'s birthday |
| `dates.addTitle` | Add date |
| `dates.editTitle` | Edit date |
| `dates.subtitle` | in {{name}}'s life |
| `dates.what` | What |
| `dates.other` | Something else |
| `dates.otherPlaceholder` | Anniversary, started new job… |
| `dates.month` | Month |
| `dates.day` | Day |
| `dates.year` | Year (optional) |
| `dates.preview` | {{date}} · Reminder at {{time}} on the day, every year |
| `dates.previewLeapDay` | In years without {{leapDay}}, it's on {{dayBefore}}. |
| `dates.previewArchived` | No reminders while {{name}} is archived. |
| `dates.badDay_other` | {{month}} has {{count}} days. |
| `dates.badYear` | Enter a year from {{min}} to {{max}}. |
| `dates.delete` | Delete date |
| `dates.deleteTitle` | Delete this date? |
| `dates.deleteBody` | Its reminder goes too. |
| `dates.error.save` | Couldn't save. Try again. |
| `snackbar.dateSavedRemindersOff` | Date saved. Reminders are off. |
| `snackbar.dateSavedScheduleFailed` | Date saved, but its reminder couldn't be set. |

## Meetup

| Key | English |
| --- | --- |
| `meetup.createTitle` | Plan a meetup |
| `meetup.editTitle` | Edit meetup |
| `meetup.with` | With |
| `meetup.addFriend` | Add a friend |
| `meetup.noFriends` | Type a name to add a friend. |
| `meetup.when` | When |
| `meetup.where` | Where (optional) |
| `meetup.wherePlaceholder` | Bar, park, video call… |
| `meetup.pastTime` | Meetups are for the future. To write about a past conversation, use Write about… on Home. |
| `meetup.preview` | Reminder at {{before}} · Note prompt at {{after}} |
| `meetup.previewNextDay` | Reminder at {{before}} · Note prompt tomorrow at {{after}} |
| `meetup.previewOnDate` | Reminder at {{before}} · Note prompt on {{date}} at {{after}} |
| `meetup.previewTooSoon` | No reminder (too soon) · Note prompt at {{after}} |
| `meetup.previewTooSoonNextDay` | No reminder (too soon) · Note prompt tomorrow at {{after}} |
| `meetup.previewTooSoonOnDate` | No reminder (too soon) · Note prompt on {{date}} at {{after}} |
| `meetup.remindersOff` | Reminders are off for this app. You can turn them on in your phone's settings. |
| `meetup.save` | Save meetup |
| `meetup.delete` | Delete meetup |
| `meetup.removeWithNote_one` | {{name}}'s note will be kept as a standalone note. |
| `meetup.removeWithNote_other` | {{count}} notes will be kept as standalone notes. |
| `meetup.deleteTitle` | Delete this meetup? |
| `meetup.deleteNoNotes` | Its reminders will be cancelled. |
| `meetup.deleteKeepsNotes_one` | {{count}} note will be kept as a standalone note. |
| `meetup.deleteKeepsNotes_other` | {{count}} notes will be kept as standalone notes. |
| `meetup.alreadyHappened` | This meetup has already happened. |
| `meetup.error.save` | Couldn't save this meetup. Try again. |
| `snackbar.meetupSaved` | Meetup saved |
| `snackbar.meetupSavedRemindersOff` | Meetup saved. Reminders are off. |
| `snackbar.meetupSavedScheduleFailed` | Meetup saved, but its reminders couldn't be set. |
| `snackbar.meetupDeleted` | Meetup deleted |

## Settings

| Key | English |
| --- | --- |
| `settings.title` | Settings |
| `settings.rowA11y` | {{label}}, {{value}} |
| `settings.reminders` | Reminders |
| `settings.before.title` | Before a meetup |
| `settings.after.title` | After a meetup |
| `settings.remindersFooter` | We'll never put what you wrote in a notification. |
| `settings.before.1h` | 1 hour before |
| `settings.before.2h` | 2 hours before |
| `settings.before.3h` | 3 hours before |
| `settings.before.morning` | Morning of ({{time}}) |
| `settings.after.1h` | 1 hour after |
| `settings.after.2h` | 2 hours after |
| `settings.after.3h` | 3 hours after |
| `settings.after.nextMorning` | Next morning ({{time}}) |
| `settings.value.1h` | 1 hour |
| `settings.value.2h` | 2 hours |
| `settings.value.3h` | 3 hours |
| `settings.value.morning` | Morning of |
| `settings.value.nextMorning` | Next morning |
| `settings.before.helper` | If that's before {{time}}, you'll get it at {{time}} instead, as long as that's still before the meetup. |
| `settings.after.helper` | If that's between {{quietStart}} and {{quietEnd}}, you'll get it at {{quietEnd}} instead. |
| `settings.pickerFooter` | Already planned meetups keep their reminders. |
| `settings.remindersOff` | Reminders are off for this app. |
| `settings.openPhoneSettings` | Open phone settings |
| `settings.backup` | Backup |
| `settings.appLock` | App lock |
| `settings.privacy` | Privacy |
| `settings.about` | About |
| `settings.version` | Version |
| `settings.versionValue` | {{version}} ({{build}}) |
| `settings.aboutFooter` | Your notes stay on this phone. |
| `snackbar.settingFailed` | Couldn't save the setting. Try again. |

## Backup (M2)

In the UI a Snapshot is "a backup"; keys and copy never say "snapshot". `backup.recommended` follows the name of an option, after a space. `{{when}}` is one of the `backup.when*` patterns.

| Key | English |
| --- | --- |
| `common.back` | Back |
| `common.continue` | Continue |
| `backup.title` | Backup |
| `backup.switch` | Back up this notebook |
| `backup.offFooter` | Your notes are only on this phone. If you lose it, they're gone. |
| `backup.offPhraseKept` | Your recovery phrase is kept, for when you turn on encrypted backups again. |
| `backup.value.off` | Off |
| `backup.value.encrypted` | Encrypted |
| `backup.value.plain` | Not encrypted |
| `backup.value.failed` | Last backup failed |
| `backup.mode` | Mode |
| `backup.autoFooter` | A backup is made after you write a note, at most once an hour. |
| `backup.last` | Last backup |
| `backup.count` | Backups kept |
| `backup.keptFooter` | The last {{count}} are kept, on this phone only. If you lose the phone or delete the app, they go too. |
| `backup.keptFooterExport` | Export one to keep a copy somewhere else. |
| `backup.failed` | Last backup failed, {{when}}. It'll try again after your next note. |
| `backup.whenToday` | Today at {{time}} |
| `backup.whenYesterday` | Yesterday at {{time}} |
| `backup.whenDate` | {{date}} at {{time}} |
| `backup.whenTodayInline` | today at {{time}} |
| `backup.whenYesterdayInline` | yesterday at {{time}} |
| `backup.modeTitle` | Backup mode |
| `backup.encrypted.title` | Encrypted |
| `backup.recommended` | (recommended) |
| `backup.encrypted.body` | Only someone with your 12-word recovery phrase can read them. If you lose the phrase, nobody can. |
| `backup.plain.title` | Not encrypted |
| `backup.plain.body` | No words to keep safe. Anyone who gets a backup can read your notes. |
| `backup.modeFooter` | Backups you already have stay as they are. |
| `backup.plainConfirm.title` | Turn on backups without encryption? |
| `backup.plainConfirm.switchTitle` | Switch to not encrypted? |
| `backup.plainConfirm.body` | Anyone with access to your iCloud/Google account can read these notes. |
| `backup.plainConfirm.turnOn` | Turn on |
| `backup.plainConfirm.switch` | Switch |
| `backup.export` | Export backup |
| `backup.exportPreparing` | Preparing… |
| `backup.exportPlainFooter` | An exported backup isn't encrypted. Anyone who gets it can read your notes. |
| `backup.restore` | Restore from backup |
| `backup.error.make` | Couldn't make a backup. Try again. |
| `snackbar.backupsOn` | Backups are on |
| `snackbar.backupsOff` | Backups are off. The ones you have are kept. |
| `snackbar.backupsNowEncrypted` | New backups will be encrypted |
| `snackbar.backupsNowPlain` | New backups won't be encrypted |

## Recovery phrase (M2)

| Key | English |
| --- | --- |
| `phrase.section` | Recovery phrase |
| `phrase.view` | View recovery phrase |
| `phrase.reset` | Reset recovery phrase |
| `phrase.title` | Your recovery phrase |
| `phrase.body` | These 12 words are the only way to read your encrypted backups. If you lose them, nobody can get them back. |
| `phrase.advice` | Write them on paper, in this order, and keep them somewhere other than this phone. |
| `phrase.wordA11y` | Word {{position}}, {{word}} |
| `phrase.written` | I've written them down |
| `phrase.checkTitle` | Check your words |
| `phrase.checkBody` | Type these three from what you wrote down. |
| `phrase.word` | Word {{position}} |
| `phrase.wordFieldA11y` | Word {{position}} of your recovery phrase |
| `phrase.wrongWord` | That isn't word {{position}}. |
| `phrase.confirmTurnOn` | Turn on backups |
| `phrase.confirmSwitch` | Encrypt new backups |
| `phrase.confirmReset` | Use new phrase |
| `phrase.stop.title` | Stop setting this up? |
| `phrase.stop.body` | The words you've seen won't work. You'll get new ones next time. |
| `phrase.stop.confirm` | Stop |
| `phrase.stop.keep` | Keep going |
| `phrase.resetConfirm.title` | Reset your recovery phrase? |
| `phrase.resetConfirm.body` | Encrypted backups made until now can only be read with the old words. Without them, they can't be read at all. |
| `phrase.resetConfirm.confirm` | Reset |
| `snackbar.phraseReset` | Your new recovery phrase is in use. |

## Welcome and Restore

| Key | English |
| --- | --- |
| `welcome.body` | Write down what your friends tell you, and read it before you see them again. |
| `welcome.start` | Get started |
| `restore.title` | Restore from backup |
| `restore.onPhone` | On this phone |
| `restore.chooseFile` | Choose a file |
| `restore.fileFooter` | Backups you exported end in .gyasnap. |
| `restore.rowA11yEncrypted` | Backup from {{when}}, encrypted |
| `restore.rowA11yPlain` | Backup from {{when}}, not encrypted |
| `restore.phraseTitle` | Enter your recovery phrase |
| `restore.phraseBody` | This backup, from {{when}}, is encrypted. Type its 12 words in order. |
| `restore.phraseCount` | {{count}} of 12 words |
| `restore.error.tooMany` | That's {{count}} words. A recovery phrase has 12. |
| `restore.error.unknownWord` | Word {{position}}, “{{word}}”, isn't one a recovery phrase can have. Check its spelling. |
| `restore.error.checksum` | These words don't go together. Check their order and spelling. |
| `restore.error.wrongPhrase` | These words don't open this backup. If you've reset your recovery phrase, use the words from before. If you're sure they're right, the backup is damaged. |
| `restore.confirm.title` | Replace everything in this notebook? |
| `restore.confirm.body` | Your friends, notes and meetups will be replaced by the backup from {{when}}. This can't be undone. |
| `restore.confirm.drafts_one` | Your draft will be deleted. |
| `restore.confirm.drafts_other` | Your {{count}} drafts will be deleted. |
| `restore.confirm.plain` | New backups won't be encrypted. |
| `restore.confirm.newPhrase` | The words you just typed will be your recovery phrase from now on. |
| `restore.confirm.replace` | Replace |
| `restore.restoring` | Restoring… |
| `restore.error.notBackup` | That file isn't a Glad You Asked backup. Nothing was changed. |
| `restore.error.newer` | That backup is from a newer version of the app. Update the app, then try again. Nothing was changed. |
| `restore.error.oldEncrypted` | That encrypted backup was made by an older test version and can't be opened any more. Nothing was changed. |
| `restore.error.damaged` | That backup is damaged and can't be read. Nothing was changed. |
| `restore.error.open` | Couldn't open that file. Nothing was changed. |
| `restore.error.failed` | Couldn't restore that backup. Nothing was changed. |
| `snackbar.restoredEncrypted` | Notebook restored. Backups are on, encrypted. |
| `snackbar.restoredPlain` | Notebook restored. Backups are on, not encrypted. |
| `snackbar.restoredNoBackup` | Notebook restored, but backups are off. Turn them on in Settings. |

## App lock (M2)

`settings.appLock` and `settings.privacy` already exist.

| Key | English |
| --- | --- |
| `lock.footer` | Asks for your face, fingerprint or passcode when you open the app, and after a minute away. |
| `lock.unlock` | Unlock |
| `lock.prompt.unlock` | Unlock your notebook |
| `lock.prompt.on` | Turn on App lock |
| `lock.prompt.off` | Turn off App lock |
| `lock.prompt.phrase` | See your recovery phrase |
| `lock.noPasscode.title` | Set a passcode first |
| `lock.noPasscode.lock` | App lock uses this phone's passcode, and it doesn't have one yet. |
| `lock.noPasscode.phrase` | To see your recovery phrase, this phone needs a passcode, so that nobody else can see it. |
| `lock.passcodeRemoved` | App lock needs a passcode on this phone. Set one to open your notebook. |
| `lock.faceIdUsage` | Glad You Asked uses Face ID to unlock your notebook and show your recovery phrase. (iOS, set in `app.json`) |

## Friend lifecycle

| Key | English |
| --- | --- |
| `friend.renameTitle` | Rename friend |
| `friend.name` | Name |
| `friend.error.rename` | Couldn't rename {{name}}. Try again. |
| `friend.renameDuplicate` | You already have a friend called {{name}}. Names can repeat; there's no merge. |
| `friend.deleteTitle_zero` | Delete {{name}}? |
| `friend.deleteTitle_one` | Delete {{name}} and {{count}} note? |
| `friend.deleteTitle_other` | Delete {{name}} and {{count}} notes? |
| `friend.deleteBodyEmpty` | This can't be undone. |
| `friend.deleteBody` | Their relations, important dates and follow-ups go too. This can't be undone. |
| `friend.deleteMeetups_one` | They'll be removed from {{count}} upcoming meetup. |
| `friend.deleteMeetups_other` | They'll be removed from {{count}} upcoming meetups. |
| `friend.deleteDrafts_one` | Your draft about them goes too. |
| `friend.deleteDrafts_other` | Your {{count}} drafts about them go too. |
| `archived.title` | Archived friends |
| `archived.unarchive` | Unarchive |
| `archived.unarchiveA11y` | Unarchive {{name}} |
| `archived.footer` | Archived friends don't show on Home or when you search to write. |
| `archived.empty` | No archived friends. |
| `snackbar.archived` | {{name}} archived |
| `snackbar.unarchived` | {{name}} is back on Home |
| `snackbar.deleted` | {{name}} deleted |

Note: i18next only uses `_zero` when the language's plural rules have it (English doesn't); implement `friend.deleteTitle_zero` as a separate key chosen in code when `count === 0`.

## Notifications

| Key | English |
| --- | --- |
| `notif.before` | Seeing {{names}} at {{time}}, {{followups}} |
| `notif.beforeTomorrow` | Seeing {{names}} tomorrow at {{time}}, {{followups}} |
| `notif.beforeNone` | Seeing {{names}} at {{time}} · nothing to follow up |
| `notif.beforeTomorrowNone` | Seeing {{names}} tomorrow at {{time}} · nothing to follow up |
| `notif.followups_one` | {{count}} follow-up |
| `notif.followups_other` | {{count}} follow-ups |
| `notif.after` | What do you remember about {{names}}? |
| `notif.birthday` | {{name}}'s birthday today |
| `notif.importantDate` | An important date for {{name}} today |
| `notif.datesChannelName` | Important dates |
| `notif.datesChannelDescription` | On the day, every year. |
| `notif.channelName` | Meetup reminders |
| `notif.channelDescription` | Before and after a meetup you planned. |

`{{names}}` uses `common.namesTwo` / `common.namesMore` (at most 2 names, then +N).

## Accessibility-only labels

| Key | English |
| --- | --- |
| `a11y.checkboxFollowup` | Follow-up |
| `a11y.sensitive` | Sensitive |
| `a11y.place` | Place |
| `a11y.back` | Back |

## Where backups are saved (M3)

`{{place}}` is `backup.place.icloud` or `backup.place.google`. The three `plainConfirm.body…` texts replace `backup.plainConfirm.body` when the build has a cloud configured. The `restore.plainCloud` dialog reuses those bodies, `backup.placeConfirm.save` and `backup.place.phone`. `snackbar.cloudKept` follows the two snackbars above it when something had arrived. See [15](./screens/15-cloud-backup.md).

| Key | English |
| --- | --- |
| `backup.placeLabel` | Save to |
| `backup.place.phone` | This phone only |
| `backup.place.phoneBody` | If you lose the phone or delete the app, your backups go too. |
| `backup.place.icloud` | iCloud Drive |
| `backup.place.google` | Google Drive |
| `backup.place.icloudBody` | And on this phone. If you lose it, you can restore on another iPhone. |
| `backup.place.googleBody` | And on this phone. If you lose it, you can restore on another Android phone. You'll sign in with Google. |
| `backup.place.googleFooter` | Glad You Asked can only see its own files in your Google Drive. |
| `backup.place.icloudOff` | Turn on iCloud Drive in the phone's settings to use it. |
| `backup.place.noPlayServices` | This phone doesn't have the Google services it needs. |
| `backup.cloudLast` | In {{place}} |
| `backup.cloudCopying` | Copying… |
| `backup.cloudOffline` | Waiting for internet |
| `backup.cloudNone` | Not yet |
| `backup.keptCloudNone` | Nothing is in {{place}} yet. The last {{count}} are kept on this phone. If you lose it or delete the app, they go too. |
| `backup.keptPhone` | The last {{count}} are kept on this phone. If you lose it or delete the app, they go too. |
| `backup.keptCloudStuck` | The last {{count}} are kept on this phone. New ones aren't reaching {{place}}, but the earlier ones are still there. |
| `backup.keptCloud` | The last {{count}} are kept on this phone, and new ones are copied to {{place}}. |
| `backup.keptCloudEncrypted.ios` | To restore from there on another iPhone you'll need your 12 words. |
| `backup.keptCloudEncrypted.android` | To restore from there on another Android phone you'll need your 12 words. |
| `backup.keptCloudPlain.ios` | You can restore from there on another iPhone. |
| `backup.keptCloudPlain.android` | You can restore from there on another Android phone. |
| `backup.offFooterCloud` | New notes are only on this phone. The backups in {{place}} are kept. |
| `backup.plainConfirm.bodyIcloud` | Anyone with access to your iCloud account can read these notes. |
| `backup.plainConfirm.bodyGoogle` | Anyone with access to your Google account can read these notes. |
| `backup.plainConfirm.bodyPhone` | Anyone who gets one of these backups can read your notes. |
| `backup.placeConfirm.title` | Save to {{place}} without encryption? |
| `backup.placeConfirm.save` | Save there |
| `backup.account` | Account |
| `backup.disconnect` | Disconnect Google Drive |
| `backup.reconnect` | Reconnect |
| `snackbar.placeCloud` | New backups will be saved to {{place}} too |
| `snackbar.placePhone` | New backups are saved on this phone only. |
| `snackbar.disconnected` | Disconnected. New backups are saved on this phone only. |
| `snackbar.cloudKept` | The ones in {{place}} are kept. |
| `backup.google.noPermission` | Glad You Asked needs your permission to keep backups in Google Drive. Try again and allow it. |
| `backup.google.offline` | You're offline. Connect to the internet, then try again. |
| `backup.google.failed` | Couldn't connect to Google Drive. Try again. |
| `backup.banner.icloudOff` | iCloud Drive is off on this phone, so backups are saved on this phone only. Turn it on in the phone's settings, under your name. |
| `backup.banner.googleDisconnected` | Google Drive is disconnected, so backups are saved on this phone only. |
| `backup.banner.icloudFull` | Your iCloud is full, so new backups are saved on this phone only. |
| `backup.banner.googleFull` | Your Google storage is full, so new backups are saved on this phone only. |
| `backup.banner.behind` | Your newest backups haven't reached {{place}}. They're on this phone. |
| `backup.value.googleReconnect` | Reconnect Google Drive |
| `backup.value.icloudOff` | iCloud Drive is off |
| `backup.value.icloudFull` | iCloud is full |
| `backup.value.googleFull` | Google storage is full |
| `restore.cloudLooking` | Looking in {{place}}… |
| `restore.cloudConnect` | Look in Google Drive |
| `restore.cloudNone` | No backups in {{place}}. |
| `restore.cloudNoOthers` | No others in {{place}}. |
| `restore.cloudIcloudOff` | iCloud Drive is off on this phone. Turn it on in the phone's settings, then come back. |
| `restore.cloudFailed` | Couldn't look in {{place}}. |
| `restore.cloudRetry` | Try again |
| `restore.error.download` | Couldn't download that backup. Check your connection, then try again. Nothing was changed. |
| `restore.confirm.cloud` | New backups will be saved to {{place}} too. |
| `restore.plainCloud.title` | Save new backups to {{place}} without encryption? |
| `settings.aboutFooterCloud` | Your notes stay on this phone, and in your backups in {{place}}. |
