/**
 * Normalizes Bengali and general Unicode strings to NFC (Canonical Composition)
 * and explicitly replaces any decomposed nukta sequences with their single
 * precomposed Unicode characters so Word/HarfBuzz/Uniscribe and browsers shape
 * Bengali glyphs (especially য়, ড়, ঢ়) cleanly:
 * - য (\u09AF) + ় (\u09BC) -> য় (\u09DF)
 * - ড (\u09A1) + ় (\u09BC) -> ড় (\u09DC)
 * - ঢ (\u09A2) + ় (\u09BC) -> ঢ় (\u09DD)
 */
export function normalizeBanglaNFC(text: string | undefined | null): string {
  if (!text) return '';
  return text
    .normalize('NFC')
    .replace(/\u09AF\u09BC/g, '\u09DF')
    .replace(/\u09A1\u09BC/g, '\u09DC')
    .replace(/\u09A2\u09BC/g, '\u09DD');
}

/**
 * Recursively applies `normalizeBanglaNFC` to all text strings inside arrays and
 * plain objects while skipping binary/data URLs (e.g., uploaded signature images
 * or audio payloads) for performance.
 */
export function deepNormalizeNFC<T>(value: T): T {
  if (typeof value === 'string') {
    if (
      value.startsWith('data:image/') ||
      value.startsWith('data:audio/') ||
      value.startsWith('blob:')
    ) {
      return value;
    }
    return normalizeBanglaNFC(value) as unknown as T;
  }

  if (Array.isArray(value)) {
    return value.map((item) => deepNormalizeNFC(item)) as unknown as T;
  }

  if (value !== null && typeof value === 'object') {
    const proto = Object.getPrototypeOf(value);
    if (proto !== Object.prototype && proto !== null) {
      return value;
    }
    const result: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      result[k] = deepNormalizeNFC(v);
    }
    return result as T;
  }

  return value;
}
