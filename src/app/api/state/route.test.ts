import { beforeEach, describe, expect, it } from "vitest"
import { mkdtempSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { GET } from "./route"
import { signSession } from "@/lib/crypto"
import { putUser, putWatch } from "@/lib/store"
import type { WatchItem } from "@/lib/types"

const SECRET = "test-secret"

beforeEach(() => {
  process.env.APP_SECRET = SECRET
  process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "sa-state-"))
  delete process.env.UPSTASH_REDIS_REST_URL
  delete process.env.UPSTASH_REDIS_REST_TOKEN
})

const seed = async (name: string, barkKey = "") => {
  await putUser({ name, pinHash: "h", barkKey, sound: "bell", createdAt: 1 })
}
const authed = (name: string, init?: RequestInit) =>
  new Request("http://x/api/state", { ...init, headers: { cookie: `sa_session=${signSession(name, SECRET)}`, ...(init?.headers ?? {}) } })

const w = (symbol: string): WatchItem[] => [{ id: `w-${symbol}`, symbol, targets: [] }]

describe("GET /api/state", () => {
  it("เห็นเฉพาะ watch ของตัวเอง + ราคาจาก cache", async () => {
    await seed("a")
    await seed("b")
    await putWatch("a", w("NBIS"))
    await putWatch("b", w("AAPL"))
    const res = await GET(authed("a"))
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.user.name).toBe("a")
    expect(body.watches.map((x: WatchItem) => x.symbol)).toEqual(["NBIS"])
    expect(body.prices).toHaveProperty("NBIS", null)
    expect(body.prices).not.toHaveProperty("AAPL")
    expect(typeof body.serverTime).toBe("number")
  })

  it("ไม่มี cookie → 401", async () => {
    const res = await GET(new Request("http://x/api/state"))
    expect(res.status).toBe(401)
  })

  it("barkKeyMasked แสดง 4 ตัวท้าย / สั้นกว่านั้น ****", async () => {
    await seed("a", "abcdEFGH1234")
    await seed("b", "ab")
    const a = await (await GET(authed("a"))).json()
    const b = await (await GET(authed("b"))).json()
    expect(a.user.barkKeyMasked).toBe("1234")
    expect(b.user.barkKeyMasked).toBe("****")
  })
})
