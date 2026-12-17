import { describe, expect, it } from "vitest"
import { evaluateAll, evaluateTarget } from "./alerts"
import { COOLDOWN_MS, type PriceSnapshot, type Target, type WatchItem } from "./types"

const t = (over: Partial<Target> = {}): Target => ({
  id: "t1",
  direction: "above",
  price: 95,
  lastFiredAt: null,
  acknowledged: false,
  ...over,
})

describe("evaluateTarget", () => {
  it("แตะครั้งแรก → ยิง + จำเวลา", () => {
    const r = evaluateTarget(t(), 95.2, 1000)
    expect(r.fire).toBe(true)
    expect(r.patch?.lastFiredAt).toBe(1000)
  })

  it("แตะที่จุดพอดี (>=) ก็ยิง", () => {
    expect(evaluateTarget(t(), 95, 1000).fire).toBe(true)
  })

  it("ยังไม่ถึงเป้า → ไม่ยิง ไม่ patch", () => {
    const r = evaluateTarget(t(), 94.9, 1000)
    expect(r.fire).toBe(false)
    expect(r.patch).toBeNull()
  })

  it("ยิงไปแล้ว ยังไม่ครบ cooldown → เงียบ", () => {
    expect(evaluateTarget(t({ lastFiredAt: 1000 }), 96, 1000 + COOLDOWN_MS - 1).fire).toBe(false)
  })

  it("ครบ cooldown และยังแตะ → ยิงซ้ำ", () => {
    expect(evaluateTarget(t({ lastFiredAt: 1000 }), 96, 1000 + COOLDOWN_MS).fire).toBe(true)
  })

  it("acknowledged แล้วแตะอยู่ → เงียบ", () => {
    expect(evaluateTarget(t({ lastFiredAt: 1000, acknowledged: true }), 96, 99999).fire).toBe(false)
  })

  it("ราคาถอย → ถอน acknowledged อัตโนมัติ", () => {
    const r = evaluateTarget(t({ acknowledged: true }), 94, 99999)
    expect(r.patch).toEqual({ acknowledged: false })
  })

  it("direction below: ลงมาถึง (<=) ยิง / ราคาสูงกว่าไม่ยิง", () => {
    expect(evaluateTarget(t({ direction: "below", price: 80 }), 80, 1).fire).toBe(true)
    expect(evaluateTarget(t({ direction: "below", price: 80 }), 81, 1).fire).toBe(false)
  })
})

describe("evaluateAll", () => {
  const snap = (symbol: string, price: number | null, alertable = true): PriceSnapshot => ({
    symbol,
    price,
    marketState: "REGULAR",
    changePercent: null,
    currency: "USD",
    updatedAt: 1,
    alertable,
  })

  const w = (id: string, symbol: string, targets: Target[]): WatchItem => ({ id, symbol, targets })

  it("ผู้ใช้ 2 คนแชร์ NBIS + หุ้น DEAD (snapshot null) — fires เฉพาะคนแตะ, updated มี patch, DEAD ไม่มีผล, input ไม่ถูกแก้", () => {
    const input = [
      { name: "a", items: [w("w1", "NBIS", [t({ id: "ta" })]), w("w2", "DEAD", [t({ id: "td" })])] },
      { name: "b", items: [w("w3", "NBIS", [t({ id: "tb", price: 200 })])] },
    ]
    const frozen = structuredClone(input)
    Object.freeze(frozen)
    Object.freeze(frozen[0])
    Object.freeze(frozen[0].items)
    Object.freeze(frozen[0].items[0])
    Object.freeze(frozen[0].items[0].targets)

    const snaps = new Map<string, PriceSnapshot>([
      ["NBIS", snap("NBIS", 96)],
      ["DEAD", snap("DEAD", null, false)],
    ])

    const { updated, fires } = evaluateAll(frozen, snaps, 1000)

    expect(fires).toHaveLength(1)
    expect(fires[0].userName).toBe("a")
    expect(fires[0].symbol).toBe("NBIS")
    expect(fires[0].price).toBe(96)

    const userA = updated.find((u) => u.name === "a")!
    const nbis = userA.items.find((i) => i.symbol === "NBIS")!
    expect(nbis.targets[0].lastFiredAt).toBe(1000)
    const dead = userA.items.find((i) => i.symbol === "DEAD")!
    expect(dead.targets[0].lastFiredAt).toBeNull()

    const userB = updated.find((u) => u.name === "b")!
    expect(userB.items[0].targets[0].lastFiredAt).toBeNull()

    // input เดิมไม่ถูกแก้
    expect(frozen[0].items[0].targets[0].lastFiredAt).toBeNull()
  })
})
