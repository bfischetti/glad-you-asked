import { act, fireEvent, render, screen } from '@testing-library/react-native';

import CaptureScreen from '../../app/capture';
import BriefScreen from '../../app/friend/[id]';
import { listBriefNotes } from '@/db/brief';
import { getFriend } from '@/db/friends';
import { saveStandaloneNote } from '@/db/notes';
import { listTagUses } from '@/db/tags';
import { toLocalDate } from '@/domain/localDate';

const mockRouter = { push: jest.fn(), back: jest.fn(), dismissTo: jest.fn() };
let mockParams: Record<string, string> = {};

jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  return {
    Stack: { Screen: () => null },
    useRouter: () => mockRouter,
    useLocalSearchParams: () => mockParams,
    useFocusEffect: (effect: () => void) => useEffect(() => effect(), [effect]),
  };
});
jest.mock('react-native-safe-area-context', () => {
  const { default: mock } = jest.requireActual('react-native-safe-area-context/jest/mock');
  return mock;
});
jest.mock('@/db/drafts', () => ({
  findDraft: async () => null,
  findDrafts: async () => [],
  keepDraft: async () => {},
  removeDraft: async () => {},
}));
const mockDb = {};
jest.mock('expo-sqlite', () => ({ useSQLiteContext: () => mockDb }));
jest.mock('@react-native-community/datetimepicker', () => ({
  __esModule: true,
  default: () => null,
  DateTimePickerAndroid: { open: jest.fn() },
}));
jest.mock('@/i18n/device', () => ({
  deviceFormatContext: () => ({ locale: 'en-GB', uses24hourClock: true, timeZone: 'UTC' }),
}));
jest.mock('@/backup/noteSaved', () => ({ noteSaved: jest.fn() }));
jest.mock('@/ui/haptics', () => ({ haptic: jest.fn() }));
jest.mock('@/db/friends', () => ({ getFriend: jest.fn(), unarchiveFriend: jest.fn() }));
jest.mock('@/db/brief', () => ({ listBriefNotes: jest.fn(), setBulletDone: jest.fn() }));
jest.mock('@/notifications/reminders', () => ({
  friendUnarchived: jest.fn(async () => {}),
  refreshDateReminders: jest.fn(async () => {}),
}));
jest.mock('@/db/importantDates', () => ({ listImportantDates: jest.fn(async () => []) }));
jest.mock('@/db/relations', () => ({ listRelations: jest.fn(async () => []) }));
jest.mock('@/db/notes', () => ({ saveStandaloneNote: jest.fn() }));
jest.mock('@/db/tags', () => ({ listTagUses: jest.fn() }));

// The two screens agree only through the route's params, which nothing else checks.
it('writes a Note from the Brief in the Capture screen that "Add note" opens', async () => {
  const martin = { id: 'f-1', name: 'Martín', archived: false, lastInTouch: null, hasNotes: false };
  jest.mocked(getFriend).mockResolvedValue(martin);
  jest.mocked(listBriefNotes).mockResolvedValue([]);
  jest.mocked(listTagUses).mockResolvedValue([]);
  jest.mocked(saveStandaloneNote).mockResolvedValue('n-1');
  mockParams = { id: martin.id };
  const brief = await render(<BriefScreen />);
  await screen.findByTestId('brief-followups');
  await fireEvent.press(screen.getByTestId('add-note'));
  await brief.unmount();

  const opened = mockRouter.push.mock.lastCall?.[0];
  expect(opened.pathname).toBe('/capture');
  mockParams = opened.params;
  await render(<CaptureScreen />);
  expect(await screen.findByText('What do you remember about Martín?')).toBeOnTheScreen();
  await fireEvent.changeText(screen.getByTestId('bullet-0'), 'Got the job');
  // Capture ignores Save for the first 600 ms, in case of a double tap.
  await act(() => new Promise((resolve) => setTimeout(resolve, 650)));
  await fireEvent.press(screen.getByTestId('capture-save'));
  expect(saveStandaloneNote).toHaveBeenCalledWith(mockDb, {
    friendId: 'f-1',
    spokeOn: toLocalDate(new Date()),
    bullets: ['Got the job'],
  });
});
