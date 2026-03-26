export function redirectSystemPath({
  path,
  initial: _initial,
}: { path: string; initial: boolean }) {
  if (path === '/bet-detail' || path === '/onboarding') {
    return path;
  }
  return '/';
}