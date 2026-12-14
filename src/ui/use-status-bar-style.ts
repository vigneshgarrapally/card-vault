import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { useScheme } from './appearance';

/**
 * Status bar icons follow the theme on every screen. Set again on each route change and on
 * coming back to the app: a file picker or dialog can leave the icons in the other style, and
 * a declarative <StatusBar> doesn't re-send a value it thinks is already set.
 */
export function useStatusBarStyle(path: string): void {
  const style = useScheme() === 'light' ? 'dark' : 'light';
  useEffect(() => {
    StatusBar.setStyle(style);
  }, [style, path]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') StatusBar.setStyle(style);
    });
    return () => {
      sub.remove();
    };
  }, [style]);
}
