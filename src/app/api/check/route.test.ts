import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest"
import { mkdtempSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

vi.mock("@/lib/quotes", () => ({ fetchSnapshots: vi.fn() }))
vi.mock("@/lib/bark", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/bark")>()
  return { ...actual, sendBark: vi.fn() }
})

import { fetchSnapshots } from "@/lib/quotes"
import { sendBark } from "@/lib/bark"
import { POST } from "./route"
import { signSession } from "@/lib/crypto"
import { getWatch, putUser, putWatch } from "@/lib/store"
import type { PriceSnapshot, Target, WatchItem } from "@/lib/types"

const fetchMock = fetchSnapshots as unknown as Mock
const barkMock = sendBark as unknown as Mock

const SECRET = "test-secret"
const CRON = "cron-secret"
const MONDAY_10_UTC = new Date("2026-12-21T10:00:00Z") // ในกรอบตลาด
const SATURDAY_12_UTC = new Date("2026-12-19T12:00:00Z") // นอกกรอบ

const snap = (symbol: string, price: number | null, alertable = true): PriceSnapshot => ({
  symbol,
  price,
  marketState: "REGULAR",
  changePercent: null,
  currency: "USD",
  updatedAt: 1,
  alertable,
})

const watch = (symbol: string, targets: Target[]): WatchItem[] => [{ id: "w1", symbol, targets }]
const t = (over: Partial<Target> = {}): Target => ({
  id: "t1",
  direction: "above",
  price: 95,
  lastFiredAt: null,
  acknowledged: false,
  ...over,
})

const seed = async (name: string, barkKey: string, items: WatchItem[]) => {
  await putUser({ name, pinHash: "h", barkKey, sound: "bell", createdAt: 1 })
  await putWatch(name, items)
}

const cronReq = () =>
  new Request("http://x/api/check", { method: "POST", headers: { "x-cron-secret": CRON } })
const cookieReq = (name: string) =>
  new Request("http://x/api/check", {
    method: "POST",
    headers: { cookie: `sa_session=${signSession(name, SECRET)}` },
  })

beforeEach(() => {
  process.env.APP_SECRET = SECRET
  process.env.CRON_SECRET = CRON
  process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "sa-check-"))
  delete process.env.UPSTASH_REDIS_REST_URL
  delete process.env.UPSTASH_REDIS_REST_TOKEN
  barkMock.mockReset()
  barkMock.mockResolvedValue(true)
  fetchMock.mockReset()
})

afterEach(() => {
  vi.useRealTimers()
})

describe("POST /api/check", () => {
  it("ในกรอบ + แตะเป้า → ยิง bark critical 1 ครั้ง + persist lastFiredAt", async () => {
    vi.useFakeTimers()
    vi.setSystemTime(MONDAY_10_UTC)
    await seed("a", "BK123", watch("NBIS", [t()]))
    fetchMock.mockResolvedValue([snap("NBIS", 96)])

    const res = await POST(cronReq())
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body).toEqual({ checked: 1, fired: 1, barkErrors: 0 })

    expect(barkMock).toHaveBeenCalledTimes(1)
    const [key, opts] = barkMock.mock.calls[0]
    expect(key).toBe("BK123")
    expect(opts.level).toBe("critical")
    expect(opts.volume).toBe(10)
    expect(opts.sound).toBe("bell")
    expect(opts.title).toContain("NBIS")

    const items = await getWatch("a")
    expect(items[0].targets[0].lastFiredAt).toBe(MONDAY_10_UTC.getTime())
  })

  it("เรียกซ้ำทันทีเวลาเดิม → fired 0 ไม่ยิงซ้ำ", async () => {
    vi.useFakeTimers()
    vi.setSystemTime(MONDAY_10_UTC)
    await seed("a", "BK123", watch("NBIS", [t()]))
    fetchMock.mockResolvedValue([snap("NBIS", 96)])

    await POST(cronReq())
    const body = await (await POST(cronReq())).json()
    expect(body.fired).toBe(0)
    expect(barkMock).toHaveBeenCalledTimes(1)
  })

  it("นอกกรอบ + cron-secret → skipped และไม่ยิง fetch เลย", async () => {
    vi.useFakeTimers()
    vi.setSystemTime(SATURDAY_12_UTC)
    await seed("a", "BK123", watch("NBIS", [t()]))

    const res = await POST(cronReq())
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ skipped: "window" })
    expect(fetchMock).not.toHaveBeenCalled()
    expect(barkMock).not.toHaveBeenCalled()
  })

  it("นอกกรอบแต่เป็น session cookie (ปุ่มมือ) → ยังทำงาน", async () => {
    vi.useFakeTimers()
    vi.setSystemTime(SATURDAY_12_UTC)
    await seed("a", "BK123", watch("NBIS", [t()]))
    fetchMock.mockResolvedValue([snap("NBIS", 96)])

    const res = await POST(cookieReq("a"))
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.checked).toBe(1)
    expect(body.fired).toBe(1)
  })

  it("ไม่มี secret/cookie → 401", async () => {
    const res = await POST(new Request("http://x/api/check", { method: "POST" }))
    expect(res.status).toBe(401)
  })

  it("bark ล้ม → barkErrors นับ แต่ lastFiredAt ยังถูก persist กันยิงซ้ำรัว", async () => {
    vi.useFakeTimers()
    vi.setSystemTime(MONDAY_10_UTC)
    await seed("a", "BK123", watch("NBIS", [t()]))
    fetchMock.mockResolvedValue([snap("NBIS", 96)])
    barkMock.mockResolvedValue(false)

    const body = await (await POST(cronReq())).json()
    expect(body.barkErrors).toBe(1)
    const items = await getWatch("a")
    expect(items[0].targets[0].lastFiredAt).toBe(MONDAY_10_UTC.getTime())
  })

  it("symbol ที่ไม่มีราคา (ERROR snapshot) → ข้าม ไม่ยิง ไม่ crash", async () => {
    vi.useFakeTimers()
    vi.setSystemTime(MONDAY_10_UTC)
    await seed("a", "BK123", [...watch("NBIS", [t()]), ...watch("DEAD", [t({ id: "t2" })])])
    fetchMock.mockResolvedValue([snap("NBIS", 96), snap("DEAD", null, false)])

    const body = await (await POST(cronReq())).json()
    expect(body.checked).toBe(2)
    expect(body.fired).toBe(1)
    expect(barkMock).toHaveBeenCalledTimes(1)
  })
})
