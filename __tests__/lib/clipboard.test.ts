import * as Clipboard from 'expo-clipboard';

import { clearCopiedIfOurs, copyAndClearLater } from '@/lib/clipboard';

let mockBoard = '';
jest.mock('expo-clipboard', () => ({
  setStringAsync: jest.fn((v: string) => {
    mockBoard = v;
    return Promise.resolve(true);
  }),
  getStringAsync: jest.fn(() => Promise.resolve(mockBoard)),
}));

beforeEach(() => {
  jest.useFakeTimers();
  mockBoard = '';
});
afterEach(() => {
  jest.useRealTimers();
});

const flush = async () => {
  await jest.advanceTimersByTimeAsync(45_000);
};

test('clears the copied value after 45 s', async () => {
  await copyAndClearLater('4111111111111111');
  expect(mockBoard).toBe('4111111111111111');
  await jest.advanceTimersByTimeAsync(44_999);
  expect(mockBoard).toBe('4111111111111111');
  await jest.advanceTimersByTimeAsync(1);
  expect(mockBoard).toBe('');
});

test('leaves the clipboard alone if the user copied something else', async () => {
  await copyAndClearLater('4111111111111111');
  mockBoard = 'their own text';
  await flush();
  expect(mockBoard).toBe('their own text');
});

test('a second copy restarts the timer for the new value', async () => {
  await copyAndClearLater('first');
  await jest.advanceTimersByTimeAsync(30_000);
  await copyAndClearLater('second');
  await jest.advanceTimersByTimeAsync(20_000);
  expect(mockBoard).toBe('second');
  await jest.advanceTimersByTimeAsync(25_000);
  expect(mockBoard).toBe('');
});

test('clearing on lock wipes our value at once', async () => {
  await copyAndClearLater('4111111111111111');
  await clearCopiedIfOurs();
  expect(mockBoard).toBe('');
  expect(Clipboard.setStringAsync).toHaveBeenLastCalledWith('');
});

test('clearing with nothing copied does nothing', async () => {
  mockBoard = 'theirs';
  await clearCopiedIfOurs();
  expect(mockBoard).toBe('theirs');
});
