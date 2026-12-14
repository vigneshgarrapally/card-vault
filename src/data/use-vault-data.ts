import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import type { Db } from '@/db/types';
import { useSession } from '@/vault/session';

/**
 * Load from the open vault each time the screen comes into focus (so returning from an edit
 * shows the change). `load` must be stable (module-level or useCallback). `reload` runs it again now.
 */
export function useVaultData<T>(load: (db: Db) => Promise<T>) {
  const db = useSession((s) => s.db);
  const [data, setData] = useState<T>();
  const [failed, setFailed] = useState(false);
  useFocusEffect(
    useCallback(() => {
      if (!db) return;
      let live = true;
      load(db).then(
        (d) => {
          if (live) {
            setData(d);
            setFailed(false);
          }
        },
        () => {
          if (live) setFailed(true);
        },
      );
      return () => {
        live = false;
      };
    }, [db, load]),
  );
  const reload = () => {
    if (!db) return;
    load(db).then(
      (d) => {
        setData(d);
        setFailed(false);
      },
      () => {
        setFailed(true);
      },
    );
  };
  /** failed: the last load threw (the data couldn't be read). */
  return { data, db, reload, failed };
}
