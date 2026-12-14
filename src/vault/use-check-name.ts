import { useEffect, useState } from 'react';

import { isFingerprintOn } from './vault-service';

/** What a fresh check asks for, for copy: "fingerprint", or "master password" when fingerprint unlock is off. */
export function useCheckName(): 'fingerprint' | 'master password' {
  const [fingerprint, setFingerprint] = useState(true);
  useEffect(() => {
    let live = true;
    void isFingerprintOn().then((on) => {
      if (live) setFingerprint(on);
    });
    return () => {
      live = false;
    };
  }, []);
  return fingerprint ? 'fingerprint' : 'master password';
}
