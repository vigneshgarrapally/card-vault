import { renderHook } from '@testing-library/react-native';
import { StatusBar } from 'expo-status-bar';
import { act } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

import { useAppearance } from '@/ui/appearance';
import { useStatusBarStyle } from '@/ui/use-status-bar-style';

let emit: (s: AppStateStatus) => void = () => undefined;
const remove = jest.fn();
let setStyle: jest.SpyInstance;
beforeEach(() => {
  useAppearance.setState({ appearance: 'light' });
  setStyle = jest.spyOn(StatusBar, 'setStyle').mockImplementation(() => undefined);
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_t, fn) => {
    emit = fn;
    return { remove };
  });
});

test('dark icons in the light theme, again on every screen and on coming back', async () => {
  const { rerender, unmount } = await renderHook(
    ({ path }: { path: string }) => {
      useStatusBarStyle(path);
    },
    {
      initialProps: { path: '/unlock' },
    },
  );
  expect(setStyle).toHaveBeenLastCalledWith('dark');
  setStyle.mockClear();
  await rerender({ path: '/restore' });
  expect(setStyle).toHaveBeenCalledWith('dark');
  setStyle.mockClear();
  emit('background');
  expect(setStyle).not.toHaveBeenCalled();
  emit('active'); // e.g. back from the file picker
  expect(setStyle).toHaveBeenCalledWith('dark');
  act(() => {
    useAppearance.setState({ appearance: 'dark' });
  });

  expect(setStyle).toHaveBeenLastCalledWith('light');
  await unmount();
  expect(remove).toHaveBeenCalled();
});
