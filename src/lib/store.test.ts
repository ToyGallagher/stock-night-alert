import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { mkdtempSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import {
  JsonFileStore,
  UpstashStore,
  bumpPinFails,
  clearPinFails,
  getLastCheckAt,
  getPrice,
  getUser,
  getWatch,
  listUserNames,
  putPrice,
  putUser,
  putWatch,
  setLastCheckAt,
} from "./store"
import type { PriceSnapshot, User, WatchItem } from "./types"

let dir: string

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "sa-"))
  delete process.env.UPSTASH_REDIS_REST_URL
  delete process.env.UPSTASH_REDIS_REST_TOKEN
  process.env.DATA_DIR = dir
})

afterEach(() => {
  delete process.env.DATA_DIR
  vi.unstubAllGlobals()
})

describe("JsonFileStore", () => {
  it("set→get roundtrip", async () => {
    const s = new JsonFileStore(dir)
    await s.set("user:a", '{"n":1}')
    expect(await s.get("user:a")).toBe('{"n":1}')
  })

  it("get key ที่ไม่มี → null", async () => {
    expect(await new JsonFileStore(dir).get("nope")).toBeNull()
  })

  it("del → get null", async () => {
    const s = new JsonFileStore(dir)
    await s.set("k", "v")
    await s.del("k")
    expect(await s.get("k")).toBeNull()
  })

  it("keys กรองตาม prefix", async () => {
    const s = new JsonFileStore(dir)
    await s.set("user:a", "1")
    await s.set("user:b", "2")
    await s.set("price:NBIS", "3")
    expect((await s.keys("user:")).sort()).toEqual(["user:a", "user:b"])
  })

  it("persist ข้าม instance ใหม่ที่ชี้ dir เดิม", async () => {
    await new JsonFileStore(dir).set("user:a", "x")
    expect(await new JsonFileStore(dir).get("user:a")).toBe("x")
  })
})

describe("UpstashStore", () => {
  const URL_ = "https://example.upstash.io"
  const TOKEN = "tk"

  it("set ส่ง raw value เป็น body ไปยัง /set/{key}", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ result: "OK" }) })
    vi.stubGlobal("fetch", fetchMock)
    await new UpstashStore(URL_, TOKEN).set("user:a", "v1")
    expect(fetchMock).toHaveBeenCalledWith(
      `${URL_}/set/${encodeURIComponent("user:a")}`,
      expect.objectContaining({ method: "POST", body: "v1" }),
    )
  })

  it("get แกะ result (JSON-encoded) ออกมาเป็นค่าจริง", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ result: JSON.stringify("v") }),
    })
    vi.stubGlobal("fetch", fetchMock)
    expect(await new UpstashStore(URL_, TOKEN).get("k")).toBe("v")
  })

  it("get ตอบ 404 → null", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 404 }))
    expect(await new UpstashStore(URL_, TOKEN).get("gone")).toBeNull()
  })

  it("keys วน SCAN จน cursor กลับเป็น 0 และกรอง prefix", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ result: { cursor: "3", keys: ["user:a", "price:NBIS"] } }),
      })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ result: { cursor: "0", keys: ["user:b"] } }) })
    vi.stubGlobal("fetch", fetchMock)
    expect((await new UpstashStore(URL_, TOKEN).keys("user:")).sort()).toEqual(["user:a", "user:b"])
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      `${URL_}/scan/0?match=${encodeURIComponent("user:*")}`,
      expect.anything(),
    )
  })
})

describe("typed helpers", () => {
  const u = (name: string): User => ({ name, pinHash: "h", barkKey: "", sound: "bell", createdAt: 1 })

  it("putUser อัปเดต userindex และ getUser คืนข้อมูล", async () => {
    await putUser(u("a"))
    await putUser(u("b"))
    expect(await listUserNames()).toEqual(["a", "b"])
    expect(await getUser("a")).toEqual(u("a"))
    expect(await getUser("ghost")).toBeNull()
  })

  it("getWatch default [] และ putWatch/getWatch roundtrip", async () => {
    expect(await getWatch("x")).toEqual([])
    const items: WatchItem[] = [
      { id: "w1", symbol: "NBIS", targets: [{ id: "t1", direction: "above", price: 95, lastFiredAt: null, acknowledged: false }] },
    ]
    await putWatch("x", items)
    expect(await getWatch("x")).toEqual(items)
  })

  it("putPrice/getPrice roundtrip", async () => {
    const snap: PriceSnapshot = {
      symbol: "NBIS",
      price: 95.2,
      marketState: "PRE",
      changePercent: 1.2,
      currency: "USD",
      updatedAt: 123,
      alertable: true,
    }
    await putPrice(snap)
    expect(await getPrice("NBIS")).toEqual(snap)
    expect(await getPrice("AAPL")).toBeNull()
  })

  it("lastCheckAt", async () => {
    expect(await getLastCheckAt()).toBe(0)
    await setLastCheckAt(555)
    expect(await getLastCheckAt()).toBe(555)
  })

  it("bumpPinFails นับถี่ขึ้นเรื่อยๆ และ clear รีเซ็ต", async () => {
    expect(await bumpPinFails("a")).toBe(1)
    expect(await bumpPinFails("a")).toBe(2)
    await clearPinFails("a")
    expect(await bumpPinFails("a")).toBe(1)
  })
})
