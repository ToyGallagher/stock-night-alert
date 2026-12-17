import { beforeEach, describe, expect, it, vi, type Mock } from "vitest"

// mock ให้เหมือน v3 จริง: default export เป็น class ต้อง new ก่อน (constructor คืน instance ร่วมตัวเดียว)
vi.mock("yahoo-finance2", () => {
  const impl = { quote: vi.fn() }
  return { default: class YahooFinance { constructor() { return impl } } }
})

import YahooFinance from "yahoo-finance2"
import { fetchSnapshots, pickEffectivePrice } from "./quotes"

const quoteMock = new YahooFinance().quote as unknown as Mock

beforeEach(() => quoteMock.mockReset())

describe("pickEffectivePrice", () => {
  it("PRE มี preMarketPrice → ใช้ pre", () => {
    expect(pickEffectivePrice({ marketState: "PRE", regularMarketPrice: 90, preMarketPrice: 92.5, postMarketPrice: null })).toEqual({ price: 92.5, source: "pre" })
  })

  it("PRE ไม่มี preMarketPrice → fallback regular", () => {
    expect(pickEffectivePrice({ marketState: "PRE", regularMarketPrice: 90, preMarketPrice: null, postMarketPrice: null })).toEqual({ price: 90, source: "regular" })
  })

  it("POST → ใช้ post", () => {
    expect(pickEffectivePrice({ marketState: "POST", regularMarketPrice: 90, preMarketPrice: null, postMarketPrice: 91.2 })).toEqual({ price: 91.2, source: "post" })
  })

  it("POSTPOST → ใช้ post ด้วย", () => {
    expect(pickEffectivePrice({ marketState: "POSTPOST", regularMarketPrice: 90, preMarketPrice: null, postMarketPrice: 88.8 })).toEqual({ price: 88.8, source: "post" })
  })

  it("REGULAR → regular", () => {
    expect(pickEffectivePrice({ marketState: "REGULAR", regularMarketPrice: 90.5, preMarketPrice: 92, postMarketPrice: null })).toEqual({ price: 90.5, source: "regular" })
  })

  it("ทุกอย่าง null → price null", () => {
    expect(pickEffectivePrice({ marketState: "REGULAR", regularMarketPrice: null, preMarketPrice: null, postMarketPrice: null }).price).toBeNull()
  })
})

describe("fetchSnapshots", () => {
  it("PRE state + preMarketPrice → snapshot ใช้ราคา pre, alertable true", async () => {
    quoteMock.mockResolvedValue({ marketState: "PRE", regularMarketPrice: 90, preMarketPrice: 92.5, postMarketPrice: null, regularMarketChangePercent: 1.2, currency: "USD" })
    const [snap] = await fetchSnapshots(["NBIS"])
    expect(snap.symbol).toBe("NBIS")
    expect(snap.price).toBe(92.5)
    expect(snap.marketState).toBe("PRE")
    expect(snap.alertable).toBe(true)
    expect(snap.changePercent).toBe(1.2)
    expect(snap.currency).toBe("USD")
    expect(typeof snap.updatedAt).toBe("number")
  })

  it("quote ล้มทั้ง 2 ครั้ง → snapshot price null alertable false และได้ครบทุก symbol", async () => {
    quoteMock
      .mockImplementationOnce(() => Promise.reject(new Error("boom")))
      .mockImplementationOnce(() => Promise.reject(new Error("boom")))
      .mockImplementationOnce(() => Promise.reject(new Error("boom")))
      .mockImplementationOnce(() => Promise.reject(new Error("boom")))
    const snaps = await fetchSnapshots(["NBIS", "AAPL"])
    expect(snaps).toHaveLength(2)
    for (const s of snaps) {
      expect(s.price).toBeNull()
      expect(s.marketState).toBe("ERROR")
      expect(s.alertable).toBe(false)
      expect(s.symbol).toMatch(/^(NBIS|AAPL)$/)
    }
    expect(quoteMock).toHaveBeenCalledTimes(4)
  })

  it("โยนครั้งแรกสำเร็จครั้งสอง (retry) → ได้ราคาปกติ", async () => {
    quoteMock
      .mockImplementationOnce(() => Promise.reject(new Error("transient")))
      .mockResolvedValueOnce({ marketState: "REGULAR", regularMarketPrice: 42, preMarketPrice: null, postMarketPrice: null, regularMarketChangePercent: null, currency: "USD" })
    const [snap] = await fetchSnapshots(["TSLA"])
    expect(snap.price).toBe(42)
    expect(snap.marketState).toBe("REGULAR")
    expect(quoteMock).toHaveBeenCalledTimes(2)
  })
})
