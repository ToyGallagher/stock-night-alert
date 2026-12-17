import { beforeEach, describe, expect, it, vi, type Mock } from "vitest"
import { mkdtempSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

vi.mock("@/lib/bark", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/bark")>()
  return { ...actual, sendBark: vi.fn() }
})

import { sendBark } from "@/lib/bark"
import { POST } from "./route"
import { signSession } from "@/lib/crypto"
import { putUser } from "@/lib/store"

const barkMock = sendBark as unknown as Mock
const SECRET = "test-secret"

beforeEach(() => {
  process.env.APP_SECRET = SECRET
  process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "sa-testalert-"))
  delete process.env.UPSTASH_REDIS_REST_URL
  delete process.env.UPSTASH_REDIS_REST_TOKEN
  barkMock.mockReset()
  barkMock.mockResolvedValue(true)
})

const seed = async (name: string, barkKey: string) => {
  await putUser({ name, pinHash: "h", barkKey, sound: "alarm", createdAt: 1 })
}
const authed = (name: string) =>
  new Request("http://x/api/test-alert", { method: "POST", headers: { cookie: `sa_session=${signSession(name, SECRET)}` } })

describe("POST /api/test-alert", () => {
  it("มี barkKey → ยิง critical พร้อม sound ของผู้ใช้ แล้วตอบ ok", async () => {
    await seed("a", "BK123")
    const res = await POST(authed("a"))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true })
    expect(barkMock).toHaveBeenCalledTimes(1)
    const [key, opts] = barkMock.mock.calls[0]
    expect(key).toBe("BK123")
    expect(opts.title).toContain("ทดสอบ")
    expect(opts.level).toBe("critical")
    expect(opts.volume).toBe(10)
    expect(opts.sound).toBe("alarm")
  })

  it("ยังไม่กรอก barkKey → 400", async () => {
    await seed("a", "")
    const res = await POST(authed("a"))
    expect(res.status).toBe(400)
    const body = await res.json()
    expect(body.error).toBe("กรอกคีย์ Bark ก่อน")
    expect(barkMock).not.toHaveBeenCalled()
  })

  it("bark ล้มเหลว → ok:false", async () => {
    await seed("a", "BK123")
    barkMock.mockResolvedValue(false)
    const res = await POST(authed("a"))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: false })
  })

  it("ไม่มี session → 401", async () => {
    const res = await POST(new Request("http://x/api/test-alert", { method: "POST" }))
    expect(res.status).toBe(401)
  })
})
