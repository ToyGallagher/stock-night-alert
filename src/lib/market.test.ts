import { describe, expect, it } from "vitest"
import { isExtendedWindow } from "./market"

describe("isExtendedWindow", () => {
  it("อาทิตย์ 09:00 UTC (16:00 ICT pre-market เปิด)", () => {
    expect(isExtendedWindow(new Date("2026-12-20T09:00:00Z"))).toBe(true)
  })

  it("อาทิตย์ 02:30 UTC (ก่อนเปิด)", () => {
    expect(isExtendedWindow(new Date("2026-12-20T02:30:00Z"))).toBe(false)
  })

  it("ศุกร์ 22:00 UTC (05:00 ICT เสาร์ ยัง post)", () => {
    expect(isExtendedWindow(new Date("2026-12-18T22:00:00Z"))).toBe(true)
  })

  it("เสาร์ 00:30 UTC (07:30 ICT หาง post ศุกร์)", () => {
    expect(isExtendedWindow(new Date("2026-12-19T00:30:00Z"))).toBe(true)
  })

  it("เสาร์ 03:00 UTC (ตลาดปิดทั้งวัน)", () => {
    expect(isExtendedWindow(new Date("2026-12-19T03:00:00Z"))).toBe(false)
  })

  it("เสาร์ 15:00 UTC", () => {
    expect(isExtendedWindow(new Date("2026-12-19T15:00:00Z"))).toBe(false)
  })

  it("จันทร์ 08:59 UTC ยังไม่เปิด", () => {
    expect(isExtendedWindow(new Date("2026-12-21T08:59:00Z"))).toBe(false)
  })
})
