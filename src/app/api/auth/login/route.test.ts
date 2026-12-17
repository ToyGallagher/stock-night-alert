import { beforeEach, describe, expect, it } from "vitest"
import { mkdtempSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { POST } from "./route"

beforeEach(() => {
  process.env.APP_SECRET = "test-secret"
  process.env.SIGNUP_CODE = "FRIENDS123"
  process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "sa-login-"))
  delete process.env.UPSTASH_REDIS_REST_URL
  delete process.env.UPSTASH_REDIS_REST_TOKEN
})

const call = (body: unknown) =>
  POST(new Request("http://x/api/auth/login", { method: "POST", body: JSON.stringify(body) }))

describe("POST /api/auth/login", () => {
  it("สมัครใหม่ด้วยรหัสถูก → 201 + Set-Cookie sa_session", async () => {
    const res = await call({ name: "a", pin: "123456", signupCode: "FRIENDS123" })
    expect(res.status).toBe(201)
    expect(res.headers.get("set-cookie")).toContain("sa_session=")
    expect(res.headers.get("set-cookie")).toContain("HttpOnly")
  })

  it("รหัสสมัครผิด → 400", async () => {
    const res = await call({ name: "a", pin: "123456", signupCode: "WRONG" })
    expect(res.status).toBe(400)
  })

  it("สมัครแบบไม่ส่งรหัส → 400", async () => {
    const res = await call({ name: "a", pin: "123456" })
    expect(res.status).toBe(400)
  })

  it("SIGNUP_CODE ไม่ได้ตั้ง → 400 พร้อมข้อความบอกให้ตั้ง", async () => {
    delete process.env.SIGNUP_CODE
    const res = await call({ name: "a", pin: "123456", signupCode: "any" })
    expect(res.status).toBe(400)
  })

  it("login PIN ถูก → 200 + cookie", async () => {
    await call({ name: "a", pin: "123456", signupCode: "FRIENDS123" })
    const res = await call({ name: "a", pin: "123456" })
    expect(res.status).toBe(200)
    expect(res.headers.get("set-cookie")).toContain("sa_session=")
  })

  it("PIN ผิด 5 ครั้ง → ครั้งที่ 6 ได้ 429", async () => {
    await call({ name: "a", pin: "123456", signupCode: "FRIENDS123" })
    for (let i = 0; i < 5; i++) {
      const res = await call({ name: "a", pin: "000000" })
      expect(res.status).toBe(401)
    }
    const blocked = await call({ name: "a", pin: "000000" })
    expect(blocked.status).toBe(429)
  })

  it("สมัครชื่อซ้ำ → 400", async () => {
    await call({ name: "a", pin: "123456", signupCode: "FRIENDS123" })
    const res = await call({ name: "a", pin: "999999", signupCode: "FRIENDS123" })
    expect(res.status).toBe(400)
  })

  it("PIN รูปแบบไม่ถูก (สั้นเกิน) → 400", async () => {
    const res = await call({ name: "b", pin: "12", signupCode: "FRIENDS123" })
    expect(res.status).toBe(400)
  })
})
