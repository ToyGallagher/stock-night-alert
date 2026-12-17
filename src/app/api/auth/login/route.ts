import { hashPin, signSession, verifyPin } from "@/lib/crypto"
import { sessionCookie } from "@/lib/http"
import { bumpPinFails, clearPinFails, getUser, putUser } from "@/lib/store"

export const runtime = "nodejs"

export async function POST(req: Request): Promise<Response> {
  let body: { name?: unknown; pin?: unknown; signupCode?: unknown }
  try {
    body = await req.json()
  } catch {
    return Response.json({ error: "คำขอไม่ถูกต้อง" }, { status: 400 })
  }

  const name = typeof body.name === "string" ? body.name.trim() : ""
  const pin = typeof body.pin === "string" ? body.pin : ""
  const signupCode = typeof body.signupCode === "string" ? body.signupCode : ""

  if (!name || !/^[0-9]{4,6}$/.test(pin)) {
    return Response.json({ error: "กรอกชื่อ และ PIN ตัวเลข 4-6 หลัก" }, { status: 400 })
  }

  const secret = process.env.APP_SECRET
  if (!secret) {
    return Response.json({ error: "เซิร์ฟเวอร์ยังไม่ตั้งค่า APP_SECRET" }, { status: 500 })
  }

  const existing = await getUser(name)

  if (!existing) {
    const code = process.env.SIGNUP_CODE
    if (!code) {
      return Response.json({ error: "ตั้งค่า SIGNUP_CODE ก่อนเปิดสมัคร" }, { status: 400 })
    }
    if (signupCode !== code) {
      return Response.json({ error: "รหัสสมัครไม่ถูกต้อง" }, { status: 400 })
    }
    await putUser({ name, pinHash: hashPin(pin), barkKey: "", sound: "bell", createdAt: Date.now() })
    return new Response(null, { status: 201, headers: { "Set-Cookie": sessionCookie(signSession(name, secret)) } })
  }

  // ผู้ใช้เดิม — พยายามสมัครชื่อซ้ำ = แจ้งชัดว่าชื่อถูกใช้แล้ว
  if (signupCode) {
    return Response.json({ error: "ชื่อนี้มีคนใช้แล้ว ลองเข้าสู่ระบบแทน" }, { status: 400 })
  }

  const fails = await bumpPinFails(name)
  if (fails > 5) {
    return Response.json({ error: "ลองผิดบ่อยเกิน รอ 5 นาทีแล้วลองใหม่" }, { status: 429 })
  }

  if (!verifyPin(pin, existing.pinHash)) {
    return Response.json({ error: "ชื่อหรือ PIN ไม่ถูกต้อง" }, { status: 401 })
  }

  await clearPinFails(name)
  return new Response(null, { status: 200, headers: { "Set-Cookie": sessionCookie(signSession(name, secret)) } })
}
