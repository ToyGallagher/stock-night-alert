import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto"

const b64u = (buf: Buffer): string => buf.toString("base64url")

/** hash PIN ด้วย scrypt + สุ่ม salt — เก็บรูป "salt:hash" (base64url ทั้งคู่) */
export function hashPin(pin: string): string {
  const salt = randomBytes(16)
  const hash = scryptSync(pin, salt, 32)
  return `${b64u(salt)}:${b64u(hash)}`
}

export function verifyPin(pin: string, stored: string): boolean {
  const [saltPart, hashPart] = stored.split(":")
  if (!saltPart || !hashPart) return false
  const salt = Buffer.from(saltPart, "base64url")
  const expected = Buffer.from(hashPart, "base64url")
  const actual = scryptSync(pin, salt, expected.length)
  return expected.length === actual.length && timingSafeEqual(expected, actual)
}

/** session token รูป "base64url(name).base64url(hmacSHA256(name))" */
export function signSession(name: string, secret: string): string {
  const payload = b64u(Buffer.from(name, "utf8"))
  const sig = b64u(createHmac("sha256", secret).update(payload).digest())
  return `${payload}.${sig}`
}

export function verifySession(token: string, secret: string): string | null {
  const [payload, sig] = token.split(".")
  if (!payload || !sig) return null
  const expected = b64u(createHmac("sha256", secret).update(payload).digest())
  const a = Buffer.from(sig)
  const b = Buffer.from(expected)
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null
  return Buffer.from(payload, "base64url").toString("utf8")
}
