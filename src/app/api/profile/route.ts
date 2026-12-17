import { currentUser, unauthorized } from "@/lib/http"
import { getUser, putUser } from "@/lib/store"

export const runtime = "nodejs"

export async function PATCH(req: Request): Promise<Response> {
  const user = await currentUser(req)
  if (!user) return unauthorized()

  const body = (await req.json().catch(() => ({}))) as { barkKey?: unknown; sound?: unknown }

  if (body.barkKey !== undefined) {
    if (typeof body.barkKey !== "string" || body.barkKey.length > 200) {
      return Response.json({ error: "คีย์ Bark ไม่ถูกต้อง" }, { status: 400 })
    }
    user.barkKey = body.barkKey.trim()
  }
  if (body.sound !== undefined) {
    if (typeof body.sound !== "string" || body.sound.length > 50) {
      return Response.json({ error: "ชื่อเสียงไม่ถูกต้อง" }, { status: 400 })
    }
    user.sound = body.sound
  }

  await putUser(user)
  return Response.json({ ok: true })
}
