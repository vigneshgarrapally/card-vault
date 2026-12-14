/** Where each lock state belongs. Every route group redirects here when it isn't allowed. */
export function homeFor(status: 'new' | 'locked' | 'unlocked'): '/setup' | '/unlock' | '/' {
  if (status === 'new') return '/setup';
  if (status === 'locked') return '/unlock';
  return '/';
}
