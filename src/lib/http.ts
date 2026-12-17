import { verifySession } from "./crypto"
import { getUser } from "./store"
import type { User } from "./types"

export const SESSION_COOKIE = "sa_session"

export function parseCookies(req: Request): Record<string, string> {
  const header = req.headers.get("cookie") ?? ""
  const out: Record<string, string> = {}
  for (const part of header.split(";")) {
    const idx = part.indexOf("=")
    if (idx < 0) continue
    const k = part.slice(0, idx).trim()
    const v = part.slice(idx + 1).trim()
    if (!k) continue
    // cookie ที่เข้ารหัสเพี้ยนต้องไม่ทำให้ 500 — เอาค่าดิบไว้เทียบ (จะไม่ match session อยู่ดี)
    try {
      out[k] = decodeURIComponent(v)
    } catch {
      out[k] = v
    }
  }
  return out
}

/** อ่านผู้ใช้จาก session cookie — ผิด/หาย/ปลอม → null (ไม่โยน) */
export async function currentUser(req: Request): Promise<User | null> {
  const secret = process.env.APP_SECRET
  if (!secret) return null
  const token = parseCookies(req)[SESSION_COOKIE]
  if (!token) return null
  const name = verifySession(token, secret)
  if (!name) return null
  return getUser(name)
}

export function unauthorized(): Response {
  return Response.json({ error: "กรุณาเข้าสู่ระบบ" }, { status: 401 })
}

export function sessionCookie(token: string): string {
  return `${SESSION_COOKIE}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=34560000`
}

export function clearSessionCookie(): string {
  return `${SESSION_COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`
}
