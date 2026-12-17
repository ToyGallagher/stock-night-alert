import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import type { PriceSnapshot, User, WatchItem } from "./types"

export interface KV {
  get(key: string): Promise<string | null>
  set(key: string, value: string): Promise<void>
  del(key: string): Promise<void>
  keys(prefix: string): Promise<string[]>
}

const b64u = (s: string): string => Buffer.from(s, "utf8").toString("base64url")

/** KV บนไฟล์ในโฟลเดอร์เดียว — สำหรับรันในเครื่อง (ไม่ต้องสมัครอะไร) */
export class JsonFileStore implements KV {
  constructor(private dir: string) {
    mkdirSync(dir, { recursive: true })
  }

  private path(key: string): string {
    return join(this.dir, b64u(key))
  }

  async get(key: string): Promise<string | null> {
    const p = this.path(key)
    if (!existsSync(p)) return null
    return readFileSync(p, "utf8")
  }

  async set(key: string, value: string): Promise<void> {
    const p = this.path(key)
    const tmp = `${p}.${process.pid}.${Date.now()}.tmp`
    writeFileSync(tmp, value, "utf8")
    renameSync(tmp, p)
  }

  async del(key: string): Promise<void> {
    const p = this.path(key)
    if (existsSync(p)) renameSync(p, `${p}.del-${Date.now()}`)
  }

  async keys(prefix: string): Promise<string[]> {
    const out: string[] = []
    for (const f of readdirSync(this.dir)) {
      if (f.includes(".tmp") || f.includes(".del-")) continue
      const key = Buffer.from(f, "base64url").toString("utf8")
      if (key.startsWith(prefix)) out.push(key)
    }
    return out
  }
}

/** KV บน Upstash Redis REST API */
export class UpstashStore implements KV {
  constructor(private url: string, private token: string) {
    this.url = url.replace(/\/+$/, "")
  }

  private async req(path: string, init?: RequestInit): Promise<unknown> {
    const res = await fetch(`${this.url}${path}`, {
      ...init,
      headers: { Authorization: `Bearer ${this.token}` },
    })
    if (!res.ok) throw new Error(`upstash ${path} → ${res.status}`)
    return res.json()
  }

  async get(key: string): Promise<string | null> {
    const enc = encodeURIComponent(key)
    let body: { result: string | null }
    try {
      body = (await this.req(`/get/${enc}`)) as { result: string | null }
    } catch (e) {
      if (e instanceof Error && e.message.includes("404")) return null
      throw e
    }
    if (body.result == null) return null
    return JSON.parse(body.result) as string
  }

  async set(key: string, value: string): Promise<void> {
    await this.req(`/set/${encodeURIComponent(key)}`, { method: "POST", body: value })
  }

  async del(key: string): Promise<void> {
    await this.req(`/del/${encodeURIComponent(key)}`)
  }

  async keys(prefix: string): Promise<string[]> {
    const out: string[] = []
    let cursor = "0"
    do {
      const body = (await this.req(
        `/scan/${cursor}?match=${encodeURIComponent(`${prefix}*`)}`,
      )) as { result: { cursor: string; keys: string[] } }
      cursor = body.result.cursor
      out.push(...body.result.keys.filter((k) => k.startsWith(prefix)))
    } while (cursor !== "0")
    return out
  }
}

export function getStore(): KV {
  const url = process.env.UPSTASH_REDIS_REST_URL
  const token = process.env.UPSTASH_REDIS_REST_TOKEN
  if (url && token) return new UpstashStore(url, token)
  return new JsonFileStore(process.env.DATA_DIR ?? "data")
}

// ---------- typed helpers ----------

export async function getUser(name: string): Promise<User | null> {
  const raw = await getStore().get(`user:${name}`)
  return raw ? (JSON.parse(raw) as User) : null
}

export async function putUser(user: User): Promise<void> {
  const store = getStore()
  await store.set(`user:${user.name}`, JSON.stringify(user))
  const raw = await store.get("userindex")
  const list: string[] = raw ? JSON.parse(raw) : []
  if (!list.includes(user.name)) {
    list.push(user.name)
    await store.set("userindex", JSON.stringify(list))
  }
}

export async function listUserNames(): Promise<string[]> {
  const raw = await getStore().get("userindex")
  return raw ? (JSON.parse(raw) as string[]) : []
}

export async function getWatch(name: string): Promise<WatchItem[]> {
  const raw = await getStore().get(`watch:${name}`)
  return raw ? (JSON.parse(raw) as WatchItem[]) : []
}

export async function putWatch(name: string, items: WatchItem[]): Promise<void> {
  await getStore().set(`watch:${name}`, JSON.stringify(items))
}

export async function getPrice(symbol: string): Promise<PriceSnapshot | null> {
  const raw = await getStore().get(`price:${symbol.toUpperCase()}`)
  return raw ? (JSON.parse(raw) as PriceSnapshot) : null
}

export async function putPrice(snap: PriceSnapshot): Promise<void> {
  await getStore().set(`price:${snap.symbol.toUpperCase()}`, JSON.stringify(snap))
}

export async function getLastCheckAt(): Promise<number> {
  const raw = await getStore().get("meta:lastCheckAt")
  return raw ? Number(raw) : 0
}

export async function setLastCheckAt(ts: number): Promise<void> {
  await getStore().set("meta:lastCheckAt", String(ts))
}

export async function bumpPinFails(name: string): Promise<number> {
  const store = getStore()
  const key = `pinfail:${name}`
  const raw = await store.get(key)
  const cur = raw ? (JSON.parse(raw) as { n: number; ts: number }) : null
  // พ้น 5 นาทีนับใหม่ (ทำให้ข้อความ "รอ 5 นาที" จริง)
  const expired = cur != null && Date.now() - cur.ts > 5 * 60 * 1000
  const next = { n: cur == null || expired ? 1 : cur.n + 1, ts: Date.now() }
  await store.set(key, JSON.stringify(next))
  return next.n
}

export async function clearPinFails(name: string): Promise<void> {
  await getStore().del(`pinfail:${name}`)
}
