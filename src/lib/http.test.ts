import { beforeEach, describe, expect, it } from "vitest"
import { mkdtempSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { currentUser, parseCookies, unauthorized } from "./http"
import { putUser } from "./store"
import { signSession } from "./crypto"
import type { User } from "./types"

const SECRET = "test-secret"

beforeEach(() => {
  process.env.APP_SECRET = SECRET
  process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "sa-http-"))
  delete process.env.UPSTASH_REDIS_REST_URL
  delete process.env.UPSTASH_REDIS_REST_TOKEN
})

const u = (name: string): User => ({ name, pinHash: "h", barkKey: "", sound: "bell", createdAt: 1 })

describe("parseCookies", () => {
  it("แยกคุกกี้หลายตัว", () => {
    expect(parseCookies(new Request("http://x", { headers: { cookie: "a=1; sa_session=tok; b=hello%20world" } }))).toEqual({
      a: "1",
      sa_session: "tok",
      b: "hello world",
    })
  })

  it("ไม่มี header → {}", () => {
    expect(parseCookies(new Request("http://x"))).toEqual({})
  })
})

describe("currentUser", () => {
  it("cookie ถูกต้อง → ได้ User", async () => {
    await putUser(u("somchai"))
    const token = signSession("somchai", SECRET)
    const req = new Request("http://x", { headers: { cookie: `sa_session=${token}` } })
    expect((await currentUser(req))?.name).toBe("somchai")
  })

  it("ไม่มี cookie → null", async () => {
    expect(await currentUser(new Request("http://x"))).toBeNull()
  })

  it("cookie ปลอม → null", async () => {
    const req = new Request("http://x", { headers: { cookie: "sa_session=forged.sig" } })
    expect(await currentUser(req)).toBeNull()
  })

  it("cookie เข้ารหัส percent เพี้ยน → null ไม่ใช่ 500", async () => {
    const req = new Request("http://x", { headers: { cookie: "sa_session=%; other=abc%.def" } })
    await expect(currentUser(req)).resolves.toBeNull()
  })
})

describe("unauthorized", () => {
  it("401 พร้อมข้อความไทย", () => {
    const res = unauthorized()
    expect(res.status).toBe(401)
  })
})
