import { beforeEach, describe, expect, it } from "vitest"
import { mkdtempSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { PATCH } from "./route"
import { GET as GET_STATE } from "../state/route"
import { signSession } from "@/lib/crypto"
import { putUser, getUser } from "@/lib/store"

const SECRET = "test-secret"

beforeEach(() => {
  process.env.APP_SECRET = SECRET
  process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "sa-profile-"))
  delete process.env.UPSTASH_REDIS_REST_URL
  delete process.env.UPSTASH_REDIS_REST_TOKEN
})

const seed = async (name: string) => {
  await putUser({ name, pinHash: "h", barkKey: "", sound: "bell", createdAt: 1 })
}
const authed = (name: string, body?: unknown, method = "PATCH") =>
  new Request("http://x/api/profile", {
    method,
    body: body === undefined ? undefined : JSON.stringify(body),
    headers: { cookie: `sa_session=${signSession(name, SECRET)}` },
  })

describe("PATCH /api/profile", () => {
  it("บันทึก barkKey + sound แล้ว state แสดง masked", async () => {
    await seed("a")
    const res = await PATCH(authed("a", { barkKey: "KEYxyz7890", sound: "alarm" }))
    expect(res.status).toBe(200)
    const user = await getUser("a")
    expect(user?.barkKey).toBe("KEYxyz7890")
    expect(user?.sound).toBe("alarm")
    const state = await (await GET_STATE(authed("a", undefined, "GET"))).json()
    expect(state.user.barkKeyMasked).toBe("7890")
  })

  it("ไม่มี session → 401", async () => {
    expect((await PATCH(new Request("http://x/api/profile", { method: "PATCH", body: "{}" }))).status).toBe(401)
  })
})
