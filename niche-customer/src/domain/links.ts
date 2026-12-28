/** Banner links come from the API. Only same-site relative paths are followed; anything else falls back. */
export function safeInternalPath(link: string | null | undefined, fallback: string): string {
  if (!link || !link.startsWith('/') || link.startsWith('//') || link.includes('\\') || [...link].some((char) => char.charCodeAt(0) < 32)) return fallback;
  return link;
}
