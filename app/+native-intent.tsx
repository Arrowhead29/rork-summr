export function redirectSystemPath({
  path,
  initial,
}: { path: string; initial: boolean }) {
  if (path === '/add-bet' || path === '/bet-detail' || path === '/onboarding') {
    return path;
  }
  return '/';
}