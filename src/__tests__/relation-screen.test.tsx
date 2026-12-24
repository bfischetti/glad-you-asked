import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Alert } from 'react-native';

import RelationScreen from '../../app/relation';
import { getFriend } from '@/db/friends';
import { addRelation, getRelation, removeRelation, updateRelation } from '@/db/relations';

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
jest.mock('@/db/friends', () => ({ getFriend: jest.fn() }));
jest.mock('@/db/relations', () => ({
  getRelation: jest.fn(),
  addRelation: jest.fn(),
  updateRelation: jest.fn(),
  removeRelation: jest.fn(),
}));

const alert = jest.spyOn(Alert, 'alert');
beforeEach(() => {
  jest.clearAllMocks();
  alert.mockImplementation(() => {});
  jest.mocked(getFriend).mockResolvedValue({
    id: 'f-1',
    name: 'Martín',
    archived: false,
    lastInTouch: null,
    hasNotes: false,
  });
  jest
    .mocked(getRelation)
    .mockResolvedValue({ id: 'r-1', name: 'Sofía', relation: 'daughter', note: null });
  jest.mocked(addRelation).mockResolvedValue('r-2');
  jest.mocked(updateRelation).mockResolvedValue();
  jest.mocked(removeRelation).mockResolvedValue();
});

const open = async (params: Record<string, string>) => {
  mockParams = params;
  await render(<RelationScreen />);
  await screen.findByTestId('relation-name');
};
const add = () => open({ friendId: 'f-1' });
const edit = () => open({ friendId: 'f-1', relationId: 'r-1' });
const answer = (text: string) =>
  act(async () =>
    alert.mock.calls
      .at(-1)![2]!
      .find((button) => button.text === text)!
      .onPress?.(),
  );

it('adds one once it has a name; Return on the last field saves too', async () => {
  await add();
  expect(screen.getByText('Add relation')).toBeOnTheScreen();
  expect(screen.getByText("in Martín's life")).toBeOnTheScreen();
  expect(screen.queryByTestId('relation-remove')).toBeNull();
  await fireEvent.changeText(screen.getByTestId('relation-name'), ' ');
  expect(screen.getByTestId('relation-save')).toBeDisabled();
  await fireEvent(screen.getByTestId('relation-note'), 'submitEditing');
  expect(addRelation).not.toHaveBeenCalled();

  await fireEvent.changeText(screen.getByTestId('relation-name'), 'Luis');
  await fireEvent.changeText(screen.getByTestId('relation-relation'), 'boss');
  await fireEvent(screen.getByTestId('relation-note'), 'submitEditing');
  expect(addRelation).toHaveBeenCalledWith(mockDb, 'f-1', {
    name: 'Luis',
    relation: 'boss',
    note: '',
  });
  expect(mockRouter.back).toHaveBeenCalledTimes(1);
});

it('edits one', async () => {
  await edit();
  expect(screen.getByText('Edit relation')).toBeOnTheScreen();
  await fireEvent.changeText(screen.getByTestId('relation-note'), 'born 2022');
  await fireEvent.press(screen.getByTestId('relation-save'));
  expect(updateRelation).toHaveBeenCalledWith(mockDb, 'r-1', {
    name: 'Sofía',
    relation: 'daughter',
    note: 'born 2022',
  });
  expect(mockRouter.back).toHaveBeenCalledTimes(1);
});

it('keeps the text when saving fails, and can try again', async () => {
  jest.mocked(updateRelation).mockRejectedValueOnce(new Error('disk'));
  await edit();
  await fireEvent.changeText(screen.getByTestId('relation-name'), 'Sofi');
  await fireEvent.press(screen.getByTestId('relation-save'));
  expect(await screen.findByText("Couldn't save. Try again.")).toBeOnTheScreen();
  expect(screen.getByTestId('relation-name').props.value).toBe('Sofi');
  expect(mockRouter.back).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByTestId('relation-save'));
  expect(mockRouter.back).toHaveBeenCalledTimes(1);
});

it('removes one only after asking', async () => {
  await edit();
  await fireEvent.press(screen.getByTestId('relation-remove'));
  expect(alert.mock.calls[0]?.[0]).toBe("Remove Sofía from Martín's relations?");
  await answer('Cancel');
  expect(removeRelation).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByTestId('relation-remove'));
  await answer('Remove');
  expect(removeRelation).toHaveBeenCalledWith(mockDb, 'r-1');
  expect(mockRouter.back).toHaveBeenCalledTimes(1);
});

it('asks before discarding changes, and only then', async () => {
  await edit();
  await fireEvent.changeText(screen.getByTestId('relation-name'), 'Sofi');
  await fireEvent.press(screen.getByTestId('modal-close'));
  expect(alert.mock.calls[0]?.[0]).toBe('Discard changes?');
  await answer('Keep editing');
  expect(mockRouter.back).not.toHaveBeenCalled();
  await fireEvent.changeText(screen.getByTestId('relation-name'), 'Sofía');
  await fireEvent.press(screen.getByTestId('modal-close'));
  expect(alert).toHaveBeenCalledTimes(1);
  expect(mockRouter.back).toHaveBeenCalledTimes(1);
});

it('saves and closes once however often Return, Save or Cancel follow', async () => {
  await add();
  await fireEvent.changeText(screen.getByTestId('relation-name'), 'Luis');
  await fireEvent(screen.getByTestId('relation-note'), 'submitEditing');
  await fireEvent(screen.getByTestId('relation-note'), 'submitEditing');
  await fireEvent.press(screen.getByTestId('relation-save'));
  await fireEvent.press(screen.getByTestId('modal-close'));
  expect(addRelation).toHaveBeenCalledTimes(1);
  expect(mockRouter.back).toHaveBeenCalledTimes(1);
  // Nor does it ask about changes that are already saved.
  expect(alert).not.toHaveBeenCalled();
});

it('closes once on a double tap on Cancel', async () => {
  await edit();
  await fireEvent.press(screen.getByTestId('modal-close'));
  await fireEvent.press(screen.getByTestId('modal-close'));
  expect(mockRouter.back).toHaveBeenCalledTimes(1);
});
