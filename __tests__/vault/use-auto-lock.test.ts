import { renderHook } from '@testing-library/react-native';
import { AppState, type AppStateStatus } from 'react-native';

import { whilePicking } from '@/vault/auto-lock';
import { lock } from '@/vault/session';
import { useAutoLock } from '@/vault/use-auto-lock';

let mockDelay = 60_000;
jest.mock('@/vault/session', () => ({
  lock: jest.fn(() => Promise.resolve()),
  useSession: { getState: () => ({ prefs: { lockDelayMs: mockDelay } }) },
}));

let emit: (s: AppStateStatus) => void = () => undefined;
const remove = jest.fn();
beforeEach(() => {
  mockDelay = 60_000;
  jest.useFakeTimers({ now: 0 });
  jest.mocked(lock).mockClear();
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_t, fn) => {
    emit = fn;
    return { remove };
  });
});
afterEach(() => {
  jest.useRealTimers();
});

test('locks after 1 minute in the background', async () => {
  await renderHook(() => {
    useAutoLock();
  });
  emit('background');
  jest.advanceTimersByTime(59_999);
  expect(lock).not.toHaveBeenCalled();
  jest.advanceTimersByTime(1);
  expect(lock).toHaveBeenCalledTimes(1);
});

test('coming back early keeps it unlocked', async () => {
  await renderHook(() => {
    useAutoLock();
  });
  emit('background');
  jest.advanceTimersByTime(30_000);
  emit('active');
  jest.advanceTimersByTime(60_000);
  expect(lock).not.toHaveBeenCalled();
});

test('coming back late locks even if the timer never fired', async () => {
  await renderHook(() => {
    useAutoLock();
  });
  emit('background');
  jest.clearAllTimers(); // Android may freeze JS timers in the background
  jest.setSystemTime(61_000);
  emit('active');
  expect(lock).toHaveBeenCalledTimes(1);
});

test('unsubscribes on unmount', async () => {
  const { unmount } = await renderHook(() => {
    useAutoLock();
  });
  emit('background');
  await unmount();
  expect(remove).toHaveBeenCalled();
  jest.advanceTimersByTime(60_000);
  expect(lock).not.toHaveBeenCalled();
});

test('follows the delay chosen in Settings: Instantly locks on leaving', async () => {
  mockDelay = 0;
  await renderHook(() => {
    useAutoLock();
  });
  emit('background');
  jest.advanceTimersByTime(0);
  expect(lock).toHaveBeenCalledTimes(1);
});

test('a picker Tijori opened (export folder, restore file) does not lock it, even on Instantly', async () => {
  mockDelay = 0;
  await renderHook(() => {
    useAutoLock();
  });
  let close: () => void = () => undefined;
  const picking = whilePicking(() => new Promise<void>((r) => (close = r)));
  emit('background');
  jest.advanceTimersByTime(30_000);
  emit('active');
  close();
  await picking;
  expect(lock).not.toHaveBeenCalled();
  // Afterwards, leaving locks as chosen again.
  emit('background');
  jest.advanceTimersByTime(0);
  expect(lock).toHaveBeenCalledTimes(1);
});

test('staying away from an open picker for over 2 minutes still locks', async () => {
  mockDelay = 0;
  await renderHook(() => {
    useAutoLock();
  });
  void whilePicking(() => new Promise<void>(() => undefined));
  emit('background');
  jest.advanceTimersByTime(119_999);
  expect(lock).not.toHaveBeenCalled();
  jest.advanceTimersByTime(1);
  expect(lock).toHaveBeenCalledTimes(1);
});
