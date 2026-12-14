import { renderHook, waitFor } from '@testing-library/react-native';
import * as Notifications from 'expo-notifications';
import { act } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

import { refreshReminders } from '@/reminders/schedule';
import { useRemindersOff } from '@/settings/reminders-off';

jest.mock('@/reminders/schedule', () => ({
  ...jest.requireActual<object>('@/reminders/schedule'),
  refreshReminders: jest.fn(() => Promise.resolve()),
}));
jest.mock('@/vault/session', () => ({
  useSession: { getState: () => ({ db: 'the-db' }) },
}));

const granted = (on: boolean) => {
  jest
    .mocked(Notifications.getPermissionsAsync)
    .mockResolvedValue({ granted: on, canAskAgain: false } as never);
};
let emit: (s: AppStateStatus) => void = () => undefined;
const remove = jest.fn();
beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_t, fn) => {
    emit = fn;
    return { remove };
  });
});

test('off while Android blocks notifications; back in the app after turning them on, reschedules', async () => {
  granted(false);
  const { result, unmount } = await renderHook(() => useRemindersOff());
  await waitFor(() => {
    expect(result.current).toBe(true);
  });
  granted(true);
  await act(async () => {
    emit('background');
    emit('active');
    await Promise.resolve();
  });
  await waitFor(() => {
    expect(result.current).toBe(false);
  });
  expect(refreshReminders).toHaveBeenCalledWith('the-db');
  await unmount();
  expect(remove).toHaveBeenCalled();
});

test('already on: nothing to show, nothing rescheduled', async () => {
  granted(true);
  const { result } = await renderHook(() => useRemindersOff());
  await act(async () => {
    emit('active');
    await Promise.resolve();
  });
  expect(result.current).toBe(false);
  expect(refreshReminders).not.toHaveBeenCalled();
});
