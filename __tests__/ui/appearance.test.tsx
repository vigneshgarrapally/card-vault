import { renderHook } from '@testing-library/react-native';
import { act } from 'react';

import {
  loadAppearance,
  showAppearance,
  useAppearance,
  useScheme,
  useTheme,
} from '@/ui/appearance';
import { palettes } from '@/ui/theme';

import { mockFs } from '../../test-utils/mock-fs';

jest.mock('expo-file-system', () => jest.requireActual<object>('../../test-utils/mock-fs'));
const mockScheme = jest.fn<'light' | 'dark' | null, []>(() => 'light');
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({
  __esModule: true,
  default: () => mockScheme(),
}));

beforeEach(() => {
  mockFs.reset();
  useAppearance.setState({ appearance: 'dark' });
});

test('dark by default, whatever the phone says', async () => {
  const { result } = await renderHook(() => useTheme());
  expect(result.current).toBe(palettes.dark);
});

test('System follows the phone; no answer means dark', async () => {
  useAppearance.setState({ appearance: 'system' });
  const { result, rerender } = await renderHook(() => useScheme());
  expect(result.current).toBe('light');
  mockScheme.mockReturnValue('dark');
  await rerender({});
  expect(result.current).toBe('dark');
  mockScheme.mockReturnValue(null);
  await rerender({});
  expect(result.current).toBe('dark');
});

test('the copy read before unlock picks the theme; a bad copy is ignored', async () => {
  showAppearance('light');
  await act(() => Promise.resolve());
  expect(mockFs.files.get('doc/appearance.txt')).toBe('light');
  useAppearance.setState({ appearance: 'dark' });
  await loadAppearance();
  expect(useAppearance.getState().appearance).toBe('light');
  mockFs.files.set('doc/appearance.txt', 'purple');
  useAppearance.setState({ appearance: 'dark' });
  await loadAppearance();
  expect(useAppearance.getState().appearance).toBe('dark');
  mockFs.files.delete('doc/appearance.txt');
  await loadAppearance();
  expect(useAppearance.getState().appearance).toBe('dark');
});
