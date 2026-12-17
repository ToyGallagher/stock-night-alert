import { sendBark } from "@/lib/bark"
import { currentUser, unauthorized } from "@/lib/http"

export const runtime = "nodejs"

export async function POST(req: Request): Promise<Response> {
  const user = await currentUser(req)
  if (!user) return unauthorized()

  if (!user.barkKey) {
    return Response.json({ error: "กรอกคีย์ Bark ก่อน" }, { status: 400 })
  }

  const ok = await sendBark(user.barkKey, {
    title: "🧪 ทดสอบระบบปลุก",
    body: "ถ้าเห็นแจ้งเตือนนี้ = ปลุกได้แน่นอน",
    sound: user.sound,
    level: "critical",
    volume: 10,
  })

  return Response.json({ ok })
}
