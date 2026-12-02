// Hashing for passwords, session tokens and the HMAC of a signed document (tamper evidence).
// The primitives in utils/crypto also work outside a secure context (plain HTTP from another device).
import { hmacSha256Hex, randomUuid, sha256Hex } from '@/utils/crypto';

/** The prototype's signing key; in the real system the API holds it. */
const SIGNING_KEY = 'wisbar-prototype-signing-key';

export const CryptoManager = {
  sha256(text: string): Promise<string> {
    return sha256Hex(text);
  },

  hmacSha256(text: string, key = SIGNING_KEY): Promise<string> {
    return hmacSha256Hex(text, key);
  },

  /** One-way password hash (prototype: salted SHA-256; the API uses a proper password hasher). */
  async hashPassword(password: string, username: string): Promise<string> {
    return `sha256$${await CryptoManager.sha256(`${username.toLowerCase()}:${password}`)}`;
  },

  uuid(): string {
    return randomUuid();
  },

  randomToken(): string {
    return randomUuid().replace(/-/g, '') + randomUuid().replace(/-/g, '');
  },
};
