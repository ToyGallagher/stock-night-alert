import { beforeEach, describe, expect, it } from "vitest"
import { mkdtempSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { DELETE, PATCH, POST } from "./route"
import { signSession } from "@/lib/crypto"
import { putUser, getWatch, putWatch } from "@/lib/store"
import type { Target, WatchItem } from "@/lib/types"

const SECRET = "test-secret"

beforeEach(() => {
  process.env.APP_SECRET = SECRET
  process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "sa-target-"))
  delete process.env.UPSTASH_REDIS_REST_URL
  delete process.env.UPSTASH_REDIS_REST_TOKEN
})

const seed = async (name: string, items: WatchItem[]) => {
  await putUser({ name, pinHash: "h", barkKey: "", sound: "bell", createdAt: 1 })
  await putWatch(name, items)
}
const authed = (name: string, body: unknown, method: "POST" | "PATCH" | "DELETE" = "POST") =>
  new Request("http://x/api/target", { method, body: JSON.stringify(body), headers: { cookie: `sa_session=${signSession(name, SECRET)}` } })

const watchWithTarget = (targetOver: Partial<Target> = {}): WatchItem[] => [
  {
    id: "w1",
    symbol: "NBIS",
    targets: [{ id: "t1", direction: "above", price: 95, lastFiredAt: null, acknowledged: false, ...targetOver }],
  },
]

describe("/api/target", () => {
  it("POST direction ไม่ถูก → 400", async () => {
    await seed("a", [{ id: "w1", symbol: "NBIS", targets: [] }])
    expect((await POST(authed("a", { watchId: "w1", direction: "up", price: 90 }))).status).toBe(400)
  })

  it("POST ราคาไม่ถูก → 400", async () => {
    await seed("a", [{ id: "w1", symbol: "NBIS", targets: [] }])
    expect((await POST(authed("a", { watchId: "w1", direction: "above", price: 0 }))).status).toBe(400)
    expect((await POST(authed("a", { watchId: "w1", direction: "above", price: -5 }))).status).toBe(400)
  })

  it("POST ถูกต้อง → target ถูกเพิ่ม (lastFiredAt null)", async () => {
    await seed("a", [{ id: "w1", symbol: "NBIS", targets: [] }])
    const res = await POST(authed("a", { watchId: "w1", direction: "below", price: 80.5 }))
    expect(res.status).toBe(200)
    const [item] = await getWatch("a")
    expect(item.targets).toHaveLength(1)
    expect(item.targets[0].direction).toBe("below")
    expect(item.targets[0].price).toBe(80.5)
    expect(item.targets[0].lastFiredAt).toBeNull()
  })

  it("PATCH price ตอน lastFiredAt=123, acknowledged=true → re-arm เป็น null/false", async () => {
    await seed("a", watchWithTarget({ lastFiredAt: 123, acknowledged: true }))
    const res = await PATCH(authed("a", { targetId: "t1", price: 90 }))
    expect(res.status).toBe(200)
    const [item] = await getWatch("a")
    expect(item.targets[0].price).toBe(90)
    expect(item.targets[0].lastFiredAt).toBeNull()
    expect(item.targets[0].acknowledged).toBe(false)
  })

  it("PATCH acknowledged:true → set เป็น true", async () => {
    await seed("a", watchWithTarget())
    const res = await PATCH(authed("a", { targetId: "t1", acknowledged: true }))
    expect(res.status).toBe(200)
    const [item] = await getWatch("a")
    expect(item.targets[0].acknowledged).toBe(true)
  })

  it("DELETE targetId → หายจริง", async () => {
    await seed("a", watchWithTarget())
    const res = await DELETE(authed("a", { targetId: "t1" }, "DELETE"))
    expect(res.status).toBe(200)
    const [item] = await getWatch("a")
    expect(item.targets).toEqual([])
  })

  it("ไม่มี session → 401", async () => {
    expect((await POST(new Request("http://x/api/target", { method: "POST", body: "{}" }))).status).toBe(401)
  })
})
