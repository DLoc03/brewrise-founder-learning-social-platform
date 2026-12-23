/**
 * Stale-while-revalidate page cache: last payload per route key, kept in
 * module memory so Back navigation and role switches render previous
 * content instantly and revalidate behind it instead of collapsing to a
 * loader. Cleared on logout via the auth-changed event payload check in
 * callers (guest refresh overwrites entries with guest data).
 */
const cache = new Map<string, unknown>();

export function readPageCache<T>(key: string): T | null {
  return (cache.get(key) as T | undefined) ?? null;
}

export function writePageCache<T>(key: string, value: T): void {
  cache.set(key, value);
}

export function clearPageCache(): void {
  cache.clear();
}
