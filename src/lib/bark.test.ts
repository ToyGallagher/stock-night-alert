import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { alertBody, alertTitle, sendBark } from "./bark"
import type { PriceSnapshot, Target } from "./types"

let fetchMock: ReturnType<typeof vi.fn>

beforeEach(() => {
  fetchMock = vi.fn().mockResolvedValue({ ok: true })
  vi.stubGlobal("fetch", fetchMock)
})
afterEach(() => vi.unstubAllGlobals())

const target = (over: Partial<Target> = {}): Target => ({
  id: "t1",
  direction: "above",
  price: 95,
  lastFiredAt: null,
  acknowledged: false,
  ...over,
})

describe("sendBark", () => {
  it("POST JSON ไปยัง endpoint พร้อม level/volume/sound", async () => {
    const ok = await sendBark("KEY123", { title: "t", body: "b", sound: "alarm", level: "critical", volume: 10 })
    expect(ok).toBe(true)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe("https://api.day.app/KEY123")
    expect(init.method).toBe("POST")
    expect(init.headers).toMatchObject({ "Content-Type": "application/json" })
    expect(JSON.parse(init.body)).toEqual({ title: "t", body: "b", sound: "alarm", level: "critical", volume: 10 })
  })

  it("default = critical เสียงดังสุด แม้ผู้เรียกไม่ส่ง level/volume", async () => {
    await sendBark("K", { title: "t", body: "b" })
    const body = JSON.parse(fetchMock.mock.calls[0][1].body)
    expect(body.level).toBe("critical")
    expect(body.volume).toBe(10)
  })

  it("ใช้ BARK_ENDPOINT env ถ้าตั้งไว้", async () => {
    process.env.BARK_ENDPOINT = "https://bark.example.com"
    try {
      await sendBark("K", { title: "t", body: "b" })
      expect(fetchMock.mock.calls[0][0]).toBe("https://bark.example.com/K")
    } finally {
      delete process.env.BARK_ENDPOINT
    }
  })

  it("fetch โยน error → false", async () => {
    fetchMock.mockImplementation(() => Promise.reject(new Error("net")))
    expect(await sendBark("K", { title: "t", body: "b" })).toBe(false)
  })

  it("res.ok = false → false", async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 500 })
    expect(await sendBark("K", { title: "t", body: "b" })).toBe(false)
  })
})

describe("alertTitle", () => {
  it("above", () => {
    expect(alertTitle("NBIS", target())).toBe("🔔 NBIS ถึง $95.00 แล้ว")
  })
  it("below", () => {
    expect(alertTitle("NBIS", target({ direction: "below", price: 80.5 }))).toBe("🔔 NBIS ลงมาถึง $80.50 แล้ว")
  })
})

describe("alertBody", () => {
  const snap = (state: string): PriceSnapshot => ({
    symbol: "NBIS",
    price: 96.25,
    marketState: state,
    changePercent: null,
    currency: "USD",
    updatedAt: 1,
    alertable: true,
  })

  it("PRE → มีคำ Pre-market + ราคา + เวลาไทย", () => {
    const body = alertBody(snap("PRE"), Date.parse("2026-12-17T03:00:00Z"))
    expect(body).toContain("96.25")
    expect(body).toContain("Pre-market")
    expect(body).toContain("10:00")
  })

  it("POST → Post-market", () => {
    expect(alertBody(snap("POST"), 0)).toContain("Post-market")
  })

  it("REGULAR → ตลาดปกติ", () => {
    expect(alertBody(snap("REGULAR"), 0)).toContain("ตลาดปกติ")
  })
})
