import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Alert } from 'react-native';

import ImportantDateScreen from '../../app/important-date';
import { getFriend } from '@/db/friends';
import {
  addImportantDate,
  listImportantDates,
  removeImportantDate,
  updateImportantDate,
  type ImportantDate,
} from '@/db/importantDates';
import { refreshDateReminders, scheduleDateReminder } from '@/notifications/reminders';
import { useReminderPermission } from '@/notifications/useReminderPermission';

const mockRouter = { back: jest.fn() };
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => mockParams,
}));
const mockDb = {};
jest.mock('expo-sqlite', () => ({ useSQLiteContext: () => mockDb }));
jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual('react-native-safe-area-context'),
  useSafeAreaInsets: () => ({ top: 0, bottom: 34, left: 0, right: 0 }),
}));
jest.mock('@/ui/haptics', () => ({ haptic: jest.fn() }));
jest.mock('@/i18n/device', () => ({
  deviceFormatContext: () => ({ locale: 'en-US', uses24hourClock: true }),
}));
const mockShowSnackbar = jest.fn();
jest.mock('@/ui/SnackbarHost', () => ({ useSnackbar: () => mockShowSnackbar }));
jest.mock('@/notifications/useReminderPermission', () => ({ useReminderPermission: jest.fn() }));
jest.mock('@/notifications/reminders', () => ({
  scheduleDateReminder: jest.fn(),
  refreshDateReminders: jest.fn(),
}));
jest.mock('@/db/friends', () => ({ getFriend: jest.fn() }));
jest.mock('@/db/importantDates', () => ({
  listImportantDates: jest.fn(),
  addImportantDate: jest.fn(),
  updateImportantDate: jest.fn(),
  removeImportantDate: jest.fn(),
}));

const birthday = {
  id: 'd-1',
  kind: 'birthday',
  label: null,
  month: 3,
  day: 14,
  year: 1992,
} satisfies ImportantDate;
const job = {
  id: 'd-2',
  kind: 'other',
  label: 'New job',
  month: 9,
  day: 2,
  year: null,
} satisfies ImportantDate;
const martin = { id: 'f-1', name: 'Martín', archived: false, lastInTouch: null, hasNotes: false };

const alert = jest.spyOn(Alert, 'alert');
beforeEach(() => {
  jest.clearAllMocks();
  alert.mockImplementation(() => {});
  jest.mocked(getFriend).mockResolvedValue(martin);
  jest.mocked(listImportantDates).mockResolvedValue([]);
  jest.mocked(addImportantDate).mockResolvedValue('d-9');
  jest.mocked(updateImportantDate).mockResolvedValue();
  jest.mocked(removeImportantDate).mockResolvedValue();
  jest.mocked(scheduleDateReminder).mockResolvedValue('scheduled');
  jest.mocked(refreshDateReminders).mockResolvedValue();
  jest.mocked(useReminderPermission).mockReturnValue('on');
});

const open = async (dates: ImportantDate[] = [], dateId?: string) => {
  mockParams = dateId ? { friendId: 'f-1', dateId } : { friendId: 'f-1' };
  jest.mocked(listImportantDates).mockResolvedValue(dates);
  await render(<ImportantDateScreen />);
  await screen.findByTestId('date-day');
};
const press = (id: string) => fireEvent.press(screen.getByTestId(id));
const type = (id: string, text: string) => fireEvent.changeText(screen.getByTestId(id), text);
const leave = (id: string) => fireEvent(screen.getByTestId(id), 'blur');
const answer = (text: string) =>
  act(async () =>
    alert.mock.calls
      .at(-1)![2]!
      .find((button) => button.text === text)!
      .onPress?.(),
  );

it('adds a Birthday from a month and a day, and sets its reminder after closing', async () => {
  await open();
  expect(screen.getByText('Add date')).toBeOnTheScreen();
  expect(screen.getByText("in Martín's life")).toBeOnTheScreen();
  expect(screen.getByTestId('date-birthday')).toBeChecked();
  expect(screen.queryByTestId('date-label')).toBeNull();
  expect(screen.queryByTestId('date-delete')).toBeNull();
  await press('date-month-3');
  expect(screen.getByRole('radio', { name: 'March' })).toBeChecked();
  expect(screen.getByTestId('date-save')).toBeDisabled();
  await type('date-day', '14');
  expect(screen.getByText('March 14 · Reminder at 09:00 on the day, every year')).toBeOnTheScreen();
  jest.mocked(scheduleDateReminder).mockImplementation(async () => {
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
    return 'scheduled';
  });
  await press('date-save');
  expect(addImportantDate).toHaveBeenCalledWith(mockDb, 'f-1', {
    kind: 'birthday',
    label: null,
    month: 3,
    day: 14,
    year: null,
  });
  expect(scheduleDateReminder).toHaveBeenCalledWith(mockDb, 'd-9');
  expect(mockShowSnackbar).not.toHaveBeenCalled();
});

it.each([
  ['off', 'Date saved. Reminders are off.'],
  ['failed', "Date saved, but its reminder couldn't be set."],
] as const)('says so when its reminder is %s', async (outcome, message) => {
  jest.mocked(scheduleDateReminder).mockResolvedValue(outcome);
  await open();
  await press('date-month-3');
  await type('date-day', '14');
  await press('date-save');
  expect(mockShowSnackbar).toHaveBeenCalledWith(message);
});

it('needs a label for anything else, and knows the word on the Birthday chip', async () => {
  await open();
  await press('date-other');
  await press('date-month-9');
  await type('date-day', '2');
  await type('date-label', '  ');
  expect(screen.getByTestId('date-save')).toBeDisabled();
  await type('date-label', ' New  job ');
  await press('date-save');
  expect(addImportantDate).toHaveBeenLastCalledWith(
    mockDb,
    'f-1',
    expect.objectContaining({ kind: 'other', label: 'New job' }),
  );

  await screen.unmount();
  await open();
  await press('date-other');
  await press('date-month-9');
  await type('date-day', '2');
  await type('date-label', ' birthDAY ');
  await press('date-save');
  expect(addImportantDate).toHaveBeenLastCalledWith(
    mockDb,
    'f-1',
    expect.objectContaining({ kind: 'birthday', label: null }),
  );
});

it('starts at something else, ready to type, when there is a Birthday already', async () => {
  await open([birthday]);
  expect(screen.getByTestId('date-other')).toBeChecked();
  expect(screen.getByTestId('date-label').props.autoFocus).toBe(true);
});

it('shows a mistake once the field is left, or the month or year changes', async () => {
  await open();
  await press('date-month-4');
  await type('date-day', '31');
  expect(screen.queryByText('April has 30 days.')).toBeNull();
  await leave('date-day');
  expect(screen.getByText('April has 30 days.')).toBeOnTheScreen();
  expect(screen.getByTestId('date-save')).toBeDisabled();
  await press('date-month-5');
  expect(screen.queryByText(/has \d+ days/)).toBeNull();
  expect(screen.getByTestId('date-save')).toBeEnabled();

  await press('date-month-2');
  expect(screen.getByText('February has 29 days.')).toBeOnTheScreen();
  await type('date-day', '29');
  await type('date-year', '1990');
  expect(screen.getByText('February 1990 has 28 days.')).toBeOnTheScreen();
  await type('date-year', '199');
  expect(screen.queryByText(/^Enter a year/)).toBeNull();
  await leave('date-year');
  expect(screen.getByText(/^Enter a year from 1900 to \d{4}\.$/)).toBeOnTheScreen();
  expect(screen.getByTestId('date-save')).toBeDisabled();
  await type('date-year', '1992');
  expect(screen.getByTestId('date-save')).toBeEnabled();
  expect(
    screen.getByText(/In years without February 29, it's on February 28\.$/),
  ).toBeOnTheScreen();
});

it('takes digits only', async () => {
  await open();
  await type('date-day', '1.');
  expect(screen.getByTestId('date-day').props.value).toBe('1');
});

it('says when no reminder will come', async () => {
  jest.mocked(useReminderPermission).mockReturnValue('off');
  await open([birthday], 'd-1');
  expect(screen.getByText(/^Reminders are off for this app/)).toBeOnTheScreen();
  await screen.unmount();
  jest.mocked(getFriend).mockResolvedValue({ ...martin, archived: true });
  await open([birthday], 'd-1');
  expect(screen.getByText('No reminders while Martín is archived.')).toBeOnTheScreen();
  expect(screen.queryByText(/^Reminders are off/)).toBeNull();
});

it('edits one, without opening the keyboard', async () => {
  await open([birthday, job], 'd-2');
  expect(screen.getByText('Edit date')).toBeOnTheScreen();
  expect(screen.getByTestId('date-label').props.autoFocus).toBe(false);
  expect(screen.getByTestId('date-label').props.value).toBe('New job');
  await type('date-year', '2023');
  await press('date-save');
  const { id, ...details } = job;
  expect(updateImportantDate).toHaveBeenCalledWith(mockDb, id, { ...details, year: 2023 });
  expect(addImportantDate).not.toHaveBeenCalled();
  expect(scheduleDateReminder).toHaveBeenCalledWith(mockDb, 'd-2');
});

it('asks before deleting, and then cancels its reminder', async () => {
  await open([birthday], 'd-1');
  await press('date-delete');
  expect(alert.mock.lastCall!.slice(0, 2)).toEqual(['Delete this date?', 'Its reminder goes too.']);
  await answer('Cancel');
  expect(removeImportantDate).not.toHaveBeenCalled();
  await press('date-delete');
  await answer('Delete');
  expect(removeImportantDate).toHaveBeenCalledWith(mockDb, 'd-1');
  expect(mockRouter.back).toHaveBeenCalledTimes(1);
  expect(refreshDateReminders).toHaveBeenCalledWith(mockDb);
});

it('asks before losing changes only', async () => {
  await open([birthday], 'd-1');
  await type('date-day', '15');
  await fireEvent.press(screen.getByText('Cancel'));
  expect(alert.mock.lastCall![0]).toBe('Discard changes?');
  await answer('Keep editing');
  expect(mockRouter.back).not.toHaveBeenCalled();
  await type('date-day', '14');
  await fireEvent.press(screen.getByText('Cancel'));
  expect(alert).toHaveBeenCalledTimes(1);
  expect(mockRouter.back).toHaveBeenCalledTimes(1);
});

it('keeps the form when saving fails', async () => {
  jest.mocked(addImportantDate).mockRejectedValueOnce(new Error('disk'));
  await open();
  await press('date-month-3');
  await type('date-day', '14');
  await press('date-save');
  expect(screen.getByText("Couldn't save. Try again.")).toBeOnTheScreen();
  expect(mockRouter.back).not.toHaveBeenCalled();
  await press('date-save');
  expect(mockRouter.back).toHaveBeenCalledTimes(1);
});

it('says so when the date is gone', async () => {
  mockParams = { friendId: 'f-1', dateId: 'gone' };
  await render(<ImportantDateScreen />);
  expect(await screen.findByText('Try again')).toBeOnTheScreen();
});
