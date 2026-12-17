import { randomUUID } from "node:crypto"
import { currentUser, unauthorized } from "@/lib/http"
import { getWatch, putWatch } from "@/lib/store"
import type { Direction } from "@/lib/types"

export const runtime = "nodejs"

function isDirection(v: unknown): v is Direction {
  return v === "above" || v === "below"
}

export async function POST(req: Request): Promise<Response> {
  const user = await currentUser(req)
  if (!user) return unauthorized()

  const body = (await req.json().catch(() => ({}))) as {
    watchId?: unknown
    direction?: unknown
    price?: unknown
  }
  const { watchId, direction, price } = body
  if (typeof watchId !== "string" || !isDirection(direction) || typeof price !== "number" || !(price > 0) || !isFinite(price)) {
    return Response.json({ error: "ข้อมูลเป้าหมายไม่ถูกต้อง (ทิศทาง above/below + ราคา > 0)" }, { status: 400 })
  }

  const items = await getWatch(user.name)
  const item = items.find((i) => i.id === watchId)
  if (!item) return Response.json({ error: "ไม่พบรายการหุ้น" }, { status: 404 })

  item.targets.push({ id: randomUUID(), direction, price, lastFiredAt: null, acknowledged: false })
  await putWatch(user.name, items)
  return Response.json({ ok: true })
}

export async function PATCH(req: Request): Promise<Response> {
  const user = await currentUser(req)
  if (!user) return unauthorized()

  const body = (await req.json().catch(() => ({}))) as {
    targetId?: unknown
    acknowledged?: unknown
    price?: unknown
    direction?: unknown
  }
  const { targetId } = body
  if (typeof targetId !== "string") {
    return Response.json({ error: "ต้องระบุ targetId" }, { status: 400 })
  }

  const items = await getWatch(user.name)
  let found = false
  for (const item of items) {
    for (const t of item.targets) {
      if (t.id !== targetId) continue
      found = true
      if (body.acknowledged === true) {
        t.acknowledged = true
      }
      const editPrice = typeof body.price === "number" && body.price > 0 && isFinite(body.price)
      const editDirection = isDirection(body.direction)
      if (editPrice || editDirection) {
        // แก้เป้า = re-arm: ถือว่าอยากได้แจ้งเตือนบนเป้าใหม่
        if (editPrice) t.price = body.price as number
        if (editDirection) t.direction = body.direction as Direction
        t.lastFiredAt = null
        t.acknowledged = false
      }
    }
  }
  if (!found) return Response.json({ error: "ไม่พบเป้าหมาย" }, { status: 404 })

  await putWatch(user.name, items)
  return Response.json({ ok: true })
}

export async function DELETE(req: Request): Promise<Response> {
  const user = await currentUser(req)
  if (!user) return unauthorized()

  const body = (await req.json().catch(() => ({}))) as { targetId?: unknown }
  const targetId = typeof body.targetId === "string" ? body.targetId : ""
  const items = await getWatch(user.name)
  let removed = false
  for (const item of items) {
    const before = item.targets.length
    item.targets = item.targets.filter((t) => t.id !== targetId)
    if (item.targets.length < before) removed = true
  }
  if (!removed) return Response.json({ error: "ไม่พบเป้าหมาย" }, { status: 404 })

  await putWatch(user.name, items)
  return Response.json({ ok: true })
}
