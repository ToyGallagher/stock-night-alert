import { describe, expect, it } from "vitest"
import { hashPin, signSession, verifyPin, verifySession } from "./crypto"

describe("crypto", () => {
  it("hash/verify PIN", () => {
    const h = hashPin("123456")
    expect(verifyPin("123456", h)).toBe(true)
    expect(verifyPin("111111", h)).toBe(false)
  })

  it("hash สุ่ม salt ไม่ซ้ำกัน", () => {
    expect(hashPin("123456")).not.toBe(hashPin("123456"))
  })

  it("session sign/verify", () => {
    const t = signSession("somchai", "s3cret")
    expect(verifySession(t, "s3cret")).toBe("somchai")
  })

  it("session ถูกแก้ → null", () => {
    const t = signSession("somchai", "s3cret")
    expect(verifySession(t.slice(0, -2) + "xx", "s3cret")).toBeNull()
    expect(verifySession("garbage", "s3cret")).toBeNull()
  })

  it("secret ผิด → null", () => {
    expect(verifySession(signSession("a", "s1"), "s2")).toBeNull()
  })
})
