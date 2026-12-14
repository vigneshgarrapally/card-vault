import { File, Paths } from 'expo-file-system';
import * as SystemUI from 'expo-system-ui';
import { useEffect } from 'react';
import {
  Appearance as NativeAppearance,
  type ImageStyle,
  StyleSheet,
  type TextStyle,
  useColorScheme,
  type ViewStyle,
} from 'react-native';
import { create } from 'zustand';

import { type Appearance, APPEARANCES, type Palette, palettes, type Scheme } from './theme';

/**
 * The choice lives in the vault's settings; this plain copy (not secret) lets Create vault,
 * Unlock and Restore use the same theme before there is a database to read.
 */
const file = () => new File(Paths.document, 'appearance.txt');
const ignore = () => undefined;

export const useAppearance = create<{ appearance: Appearance }>()(() => ({ appearance: 'dark' }));

const isAppearance = (v: string): v is Appearance => (APPEARANCES as readonly string[]).includes(v);

export async function loadAppearance(): Promise<void> {
  try {
    const f = file();
    if (!f.exists) return;
    const v = (await f.text()).trim();
    if (isAppearance(v)) useAppearance.setState({ appearance: v });
  } catch {
    // No copy readable: dark, the default.
  }
}

/** Show this appearance now and remember it for the next Unlock. */
export function showAppearance(appearance: Appearance): void {
  if (useAppearance.getState().appearance === appearance) return;
  useAppearance.setState({ appearance });
  void Promise.resolve()
    .then(() => file().write(appearance))
    .catch(ignore);
}

export function useScheme(): Scheme {
  const appearance = useAppearance((s) => s.appearance);
  const system = useColorScheme();
  if (appearance !== 'system') return appearance;
  return system === 'light' ? 'light' : 'dark';
}

export const useTheme = (): Palette => palettes[useScheme()];

/** Android follows the choice too: system dialogs, bar icons and the window behind the app. */
export function useNativeAppearance(): void {
  const appearance = useAppearance((s) => s.appearance);
  const { bg } = useTheme();
  useEffect(() => {
    NativeAppearance.setColorScheme(appearance === 'system' ? 'auto' : appearance);
  }, [appearance]);
  useEffect(() => {
    void Promise.resolve()
      .then(() => SystemUI.setBackgroundColorAsync(bg))
      .catch(ignore);
  }, [bg]);
}

/** A style hook: the sheet is built once per palette, when the module loads. */
type Styles = Record<string, ViewStyle | TextStyle | ImageStyle>;

export function makeStyles<T extends Styles>(build: (c: Palette) => T) {
  const sheets = {
    dark: StyleSheet.create(build(palettes.dark)),
    light: StyleSheet.create(build(palettes.light)),
  };
  return (): T => sheets[useScheme()];
}
