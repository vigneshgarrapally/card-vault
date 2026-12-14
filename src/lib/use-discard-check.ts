import { useNavigation, usePreventRemove } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';

import { useSession } from '@/vault/session';

/**
 * While `dirty`, leaving the screen asks "Discard this <what>?". Locking never asks (it can't
 * wait); it notes the lost draft for the Unlock screen instead. Leave on purpose (after a save)
 * through the returned function: `leave(() => router.back())`.
 */
export function useDiscardCheck(dirty: boolean, what: string): (go: () => void) => void {
  const navigation = useNavigation();
  const unlocked = useSession((s) => s.status === 'unlocked');
  // The block must be off before navigating again, or the same leave is blocked again.
  const [allowed, setAllowed] = useState(false);
  const pending = useRef<(() => void) | null>(null);
  const dirtyNow = useRef(dirty);
  useEffect(() => {
    dirtyNow.current = dirty && !allowed;
  }, [dirty, allowed]);

  useEffect(() => {
    if (!allowed) return;
    pending.current?.();
    pending.current = null;
  }, [allowed]);

  const leave = (go: () => void) => {
    pending.current = go;
    setAllowed(true);
  };

  usePreventRemove(dirty && unlocked && !allowed, ({ data }) => {
    Alert.alert(
      `Discard this ${what}?`,
      'What you typed hasn’t been saved. If you leave now, it’s gone.',
      [
        { text: 'Keep editing', style: 'cancel' },
        {
          text: 'Discard',
          style: 'destructive',
          onPress: () => {
            leave(() => {
              navigation.dispatch(data.action);
            });
          },
        },
      ],
    );
  });

  useEffect(
    () => () => {
      if (dirtyNow.current && useSession.getState().status === 'locked') {
        useSession.setState({ lostDraft: what });
      }
    },
    [what],
  );

  return leave;
}
