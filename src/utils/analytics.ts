/**
 * GA4 events. Coarse, non-identifying values only: never the SQL text.
 */
type EventParams = Record<string, string | number | boolean | undefined>;

export function track(name: string, params: EventParams = {}): void {
  if (typeof window === 'undefined') return;
  const gtag = (window as unknown as { gtag?: (...args: unknown[]) => void }).gtag;
  if (typeof gtag !== 'function') return;
  try {
    gtag('event', name, params);
  } catch {
    // Analytics must never break the workspace.
  }
}
