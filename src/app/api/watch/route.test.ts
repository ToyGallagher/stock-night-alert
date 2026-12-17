import { beforeEach, describe, expect, it } from "vitest"
import { mkdtempSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { DELETE, POST } from "./route"
import { signSession } from "@/lib/crypto"
import { getUser, putUser, getWatch } from "@/lib/store"

const SECRET = "test-secret"

beforeEach(() => {
  process.env.APP_SECRET = SECRET
  process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "sa-watch-"))
  delete process.env.UPSTASH_REDIS_REST_URL
  delete process.env.UPSTASH_REDIS_REST_TOKEN
})

const seed = async (name: string) => {
  await putUser({ name, pinHash: "h", barkKey: "", sound: "bell", createdAt: 1 })
}
const authed = (name: string, body?: unknown, method = "POST") =>
  new Request("http://x/api/watch", {
    method,
    body: body === undefined ? undefined : JSON.stringify(body),
    headers: { cookie: `sa_session=${signSession(name, SECRET)}` },
  })

describe("/api/watch", () => {
  it("POST 'nBis' → เป็น NBIS พร้อม id + targets ว่าง", async () => {
    await seed("a")
    const res = await POST(authed("a", { symbol: "nBis" }))
    expect(res.status).toBe(200)
    const items = await getWatch("a")
    expect(items).toHaveLength(1)
    expect(items[0].symbol).toBe("NBIS")
    expect(items[0].targets).toEqual([])
    expect(typeof items[0].id).toBe("string")
  })

  it("ซ้ำในผู้ใช้เดียวกัน → 400", async () => {
    await seed("a")
    await POST(authed("a", { symbol: "NBIS" }))
    const res = await POST(authed("a", { symbol: "NBIS" }))
    expect(res.status).toBe(400)
  })

  it("symbol ผิดรูป → 400", async () => {
    await seed("a")
    expect((await POST(authed("a", { symbol: "ABC$" }))).status).toBe(400)
    expect((await POST(authed("a", { symbol: "TOOLONGSYMBOL" }))).status).toBe(400)
    expect((await POST(authed("a", { symbol: "" }))).status).toBe(400)
  })

  it("DELETE watchId → หายจริง", async () => {
    await seed("a")
    await POST(authed("a", { symbol: "NBIS" }))
    const [item] = await getWatch("a")
    const res = await DELETE(authed("a", { watchId: item.id }, "DELETE"))
    expect(res.status).toBe(200)
    expect(await getWatch("a")).toEqual([])
  })

  it("ไม่มี session → 401", async () => {
    expect((await POST(new Request("http://x/api/watch", { method: "POST", body: "{}" }))).status).toBe(401)
  })
})
