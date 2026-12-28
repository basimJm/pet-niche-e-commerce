/** A new deployment exists when the server reports a different build id than the one this tab runs. */
export function isNewVersion(current: string, remote: unknown): boolean {
  if (typeof remote !== 'object' || remote === null || !('buildId' in remote)) return false;
  const id = (remote as { buildId: unknown }).buildId;
  return typeof id === 'string' && id.length > 0 && id !== current;
}
