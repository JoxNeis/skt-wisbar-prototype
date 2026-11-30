import { afterEach, describe, expect, it } from 'vitest';
import { hmacSha256Hex, randomUuid, sha256Hex } from './crypto';

const native = globalThis.crypto;
/** Plain HTTP from another device: only getRandomValues exists. */
function insecureContext() {
  Object.defineProperty(globalThis, 'crypto', { value: { getRandomValues: native.getRandomValues.bind(native) }, configurable: true });
}
afterEach(() => { Object.defineProperty(globalThis, 'crypto', { value: native, configurable: true }); });

const samples = ['', 'abc', 'budi.santoso:demo', 'x'.repeat(55), 'y'.repeat(64), 'z'.repeat(1000), 'tanda tangan · ✓'];

describe('crypto outside a secure context', () => {
  it('hashes exactly like crypto.subtle', async () => {
    const expected = await Promise.all(samples.map(sha256Hex));
    const expectedHmac = await Promise.all(samples.map(s => hmacSha256Hex(s, 'wisbar-prototype-signing-key')));
    const longKey = await hmacSha256Hex('abc', 'k'.repeat(100));
    insecureContext();
    expect(await Promise.all(samples.map(sha256Hex))).toEqual(expected);
    expect(await Promise.all(samples.map(s => hmacSha256Hex(s, 'wisbar-prototype-signing-key')))).toEqual(expectedHmac);
    expect(await hmacSha256Hex('abc', 'k'.repeat(100))).toBe(longKey);
  });

  it('makes v4 UUIDs', () => {
    insecureContext();
    const ids = new Set(Array.from({ length: 200 }, randomUuid));
    expect(ids.size).toBe(200);
    for (const id of ids) expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });
});
