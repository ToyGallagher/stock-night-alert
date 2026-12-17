import { randomUUID } from "node:crypto"
import { currentUser, unauthorized } from "@/lib/http"
import { getWatch, putWatch } from "@/lib/store"

export const runtime = "nodejs"

const SYMBOL_RE = /^[A-Z.\-]{1,10}$/

export async function POST(req: Request): Promise<Response> {
  const user = await currentUser(req)
  if (!user) return unauthorized()

  const body = (await req.json().catch(() => ({}))) as { symbol?: unknown }
  const symbol = typeof body.symbol === "string" ? body.symbol.trim().toUpperCase() : ""
  if (!SYMBOL_RE.test(symbol)) {
    return Response.json({ error: "สัญลักษณ์หุ้นไม่ถูกต้อง (A-Z . - ยาว 1-10)" }, { status: 400 })
  }

  const items = await getWatch(user.name)
  if (items.some((i) => i.symbol === symbol)) {
    return Response.json({ error: "มีหุ้นนี้อยู่ในรายการแล้ว" }, { status: 400 })
  }

  items.push({ id: randomUUID(), symbol, targets: [] })
  await putWatch(user.name, items)
  return Response.json({ ok: true })
}

export async function DELETE(req: Request): Promise<Response> {
  const user = await currentUser(req)
  if (!user) return unauthorized()

  const body = (await req.json().catch(() => ({}))) as { watchId?: unknown }
  const watchId = typeof body.watchId === "string" ? body.watchId : ""
  const items = await getWatch(user.name)
  const next = items.filter((i) => i.id !== watchId)
  if (next.length === items.length) {
    return Response.json({ error: "ไม่พบรายการ" }, { status: 404 })
  }
  await putWatch(user.name, next)
  return Response.json({ ok: true })
}
