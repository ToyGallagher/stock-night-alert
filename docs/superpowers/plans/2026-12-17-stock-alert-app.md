# Stock Night Alert — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** เว็บแอพ PWA มืดมินิมอล ตื่นมาขาย/ซื้อหุ้นสหรัฐฯ ตอนกลางคืน — ดูราคา (รวม Pre/Post), ตั้งเป้าต่อคน, ยิง Bark critical ปลุก iPhone, ครอลด้วย GitHub Actions ทุก 5 นาที

**Architecture:** Next.js App Router หน้าเดียว + API routes เบาๆ บน Vercel; ตรรกะล้วนทั้งหมด (evaluator, market window, crypto, Bark) อยู่ใน `src/lib/*` เป็น pure/testable; storage ผ่าน KV adapter (Upstash REST ใน prod / ไฟล์ JSON ใน dev-test); cron ภายนอกยิง `POST /api/check` ด้วย secret

**Tech Stack:** Next.js 15 (App Router, TypeScript strict), Tailwind CSS v4, yahoo-finance2, Vitest, sharp (devDep — สร้างไอคอนครั้งเดียว), Upstash Redis REST (fetch ตรง ไม่มี SDK)

**Spec:** `docs/superpowers/specs/2026-12-17-stock-alert-design.md`

## Global Constraints

- Node 20+, TypeScript strict, ทุกไฟล์ใหม่ใน `src/`
- Runtime deps อนุญาตเฉพาะ: `next`, `react`, `react-dom`, `yahoo-finance2` — ห้ามอื่น
- Dev deps: `typescript`, `@types/react`, `@types/react-dom`, `@types/node`, `tailwindcss@4`, `@tailwindcss/postcss`, `postcss`, `vitest`, `sharp`
- ธีมมืด `bg-neutral-950` / `text-neutral-100` / accent `emerald`, มือถือก่อน (max-width 420px กึ่งกลาง)
- UI copy เป็นภาษาไทยทั้งหมด; symbol หุ้น uppercase เสมอ; เงินแสดง 2 ตำแหน่ง
- import ภายใน `src` ใช้ alias `@/lib/...` เสมอ; test ที่ `vi.mock` ต้องใช้ specifier เดียวกับที่ code จริง import
- ค่าคงที่: `COOLDOWN_MS = 15 * 60 * 1000`, Bark `level="critical"`, `volume=10`, cookie ชื่อ `sa_session`
- KV key: `user:{name}`, `watch:{name}`, `price:{SYMBOL}`, `userindex`, `meta:lastCheckAt`, `pinfail:{name}`
- ฟรีทั้งหมด (Vercel Hobby, Upstash Free, GitHub public repo)
- Commit ทุก task ตามขั้นของแผน ด้วยข้อความ `feat:/test:/chore:` สั้นๆ

## Review Focus

1. **Yahoo ล่ม/หุ้นพิมพ์ผิด** (quote ไม่ได้/ราคา null) — ต้องไม่ crash, ไม่ยิงแจ้งเตือน, symbol อื่นประมวลผลต่อได้ → test ใน Task 5 (fetchSnapshots คืน snapshot `price:null, alertable:false`) และ Task 10 (check ข้าม snapshot null)
2. **แก้เป้าตอนราคาแตะอยู่** ต้อง re-arm ยิงรอบถัดไป (ตั้งใจ) และแก้ตอนไม่แตะต้องเงียบสนิท → test ใน Task 9 (PATCH target price → `lastFiredAt=null, acknowledged=false`)
3. **Bark ล่มตอนยิงจริง** — สถานะ `lastFiredAt` ต้อง persist ก่อน/แม้ส่งไม่สำเร็จ กันยิงซ้ำรัว และรายงาน error กลับ → test ใน Task 10 (bark reject → patched อยู่ดี)
4. **คุกกี้ถูกแก้/ปลอม** (HMAC ผิด) — ต้องเป็น "ไม่ล็อกอิน" ไม่ใช่ 500 → test ใน Task 8
5. **เดารหัส PIN รัวๆ** — ผิดติดกัน 5 ครั้ง → 429 หน่วงชั่วคราว; สมัครโดยไม่มี `SIGNUP_CODE` env → ข้อความชัดเจน → test ใน Task 8

---

### Task 1: Scaffold โปรเจกต์ + tooling

**Files:**
- Create: `package.json`, `tsconfig.json`, `next.config.ts`, `postcss.config.mjs`, `vitest.config.ts`, `.gitignore`, `.env.example`, `src/app/layout.tsx`, `src/app/page.tsx`, `src/app/globals.css`, `src/lib/smoke.test.ts`, `next-env.d.ts` (สร้างโดย next)

**Interfaces:**
- Produces: โปรเจกต์รันได้ `npm run dev` / `npm run build` / `npx vitest run`; env vars ทั้งหมดประกาศใน `.env.example`: `APP_SECRET`, `CRON_SECRET`, `SIGNUP_CODE`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `DATA_DIR` (คอมเมนต์อธิบายทีละตัว, Upstash ว่าง = โหมดไฟล์)

- [ ] **Step 1: ติดตั้งแพ็กเกจ**

```bash
npm init -y >/dev/null
npm i next@15 react@19 react-dom@19 yahoo-finance2
npm i -D typescript @types/react @types/react-dom @types/node tailwindcss@4 @tailwindcss/postcss postcss vitest sharp
```

- [ ] **Step 2: เขียนไฟล์ config**

`package.json` scripts: `dev`, `build`, `start`, `test: vitest run`, `test:watch: vitest` (`"type": "module"` ห้ามใส่ — Next ใช้ CJS config ได้)
`tsconfig.json`: strict, `"jsx": "preserve"`, moduleResolution bundler, paths `@/* → src/*`, include `src`, `next-env.d.ts`, `.next/types`
`postcss.config.mjs`: `plugins: {"@tailwindcss/postcss": {}}`
`vitest.config.ts`: `test: { include: ["src/**/*.test.ts"] }` (environment node) + `resolve: { alias: { "@": path.resolve("src") } }`
`.gitignore`: `node_modules/ .next/ data/ .env .env.local *.tsbuildinfo`
`src/app/globals.css`: `@import "tailwindcss";` + `body { @apply bg-neutral-950 text-neutral-100; }`

- [ ] **Step 3: เขียน layout/page ฐาน + ตรวจรัน**

`src/app/layout.tsx`: `<html lang="th" class="dark">`, metadata title "หน้าเฝ้าหุ้น — Stock Night Alert"
`src/app/page.tsx`: placeholder `<main class="mx-auto max-w-[420px] p-4">ยังไม่มีอะไร</main>`

- [ ] **Step 4: ตรวจสอบ**

Run: `npm run build && npx vitest run`
Expected: build สำเร็จ (หน้า / ถูก generate), vitest เขียวผ่าน `smoke.test.ts`

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "chore: scaffold Next.js + Tailwind + vitest"
```

---

### Task 2: Types + crypto (PIN hash + session)

**Files:**
- Create: `src/lib/types.ts`, `src/lib/crypto.ts`
- Test: `src/lib/crypto.test.ts`

**Interfaces:**
- Produces:
  - `types.ts`: `type Direction = "above" | "below"`; `interface Target { id: string; direction: Direction; price: number; lastFiredAt: number | null; acknowledged: boolean }`; `interface WatchItem { id: string; symbol: string; targets: Target[] }`; `interface User { name: string; pinHash: string; barkKey: string; sound: string; createdAt: number }`; `interface PriceSnapshot { symbol: string; price: number | null; marketState: string; changePercent: number | null; currency: string; updatedAt: number; alertable: boolean }`; `const COOLDOWN_MS = 15 * 60 * 1000`
  - `crypto.ts`: `hashPin(pin: string): string` (scrypt สุ่ม salt, เก็บรูป `salt:hash` base64url), `verifyPin(pin: string, stored: string): boolean`, `signSession(name: string, secret: string): string` (`base64url(name).hmacSHA256`), `verifySession(token: string, secret: string): string | null`

- [ ] **Step 1: เขียน test ล้ม**

```ts
import { hashPin, verifyPin, signSession, verifySession } from "./crypto"
it("hash/verify PIN", () => { const h = hashPin("123456"); expect(verifyPin("123456", h)).toBe(true); expect(verifyPin("111111", h)).toBe(false) })
it("hash สุ่ม salt ไม่ซ้ำกัน", () => expect(hashPin("123456")).not.toBe(hashPin("123456")))
it("session sign/verify", () => { const t = signSession("somchai", "s3cret"); expect(verifySession(t, "s3cret")).toBe("somchai") })
it("session ถูกแก้ → null", () => { const t = signSession("somchai", "s3cret"); expect(verifySession(t.slice(0, -2) + "xx", "s3cret")).toBeNull(); expect(verifySession("garbage", "s3cret")).toBeNull() })
it("secret ผิด → null", () => expect(verifySession(signSession("a", "s1"), "s2")).toBeNull())
```

- [ ] **Step 2: Run ให้แดง** — `npx vitest run src/lib/crypto.test.ts` → FAIL (module not found)
- [ ] **Step 3: Implement** ด้วย `node:crypto`: `scryptSync(pin, salt, 32)`, `randomBytes(16)`, `createHmac("sha256", secret)` — ไม่มีอะลกอริทึมอื่นให้เลือก
- [ ] **Step 4: Run ให้เขียว** — expected PASS ทุก test
- [ ] **Step 5: Commit** — `git add src/lib && git commit -m "feat: types + pin hashing + signed session"`

---

### Task 3: KV store (Upstash + JSON file fallback)

**Files:**
- Create: `src/lib/store.ts`
- Test: `src/lib/store.test.ts`

**Interfaces:**
- Consumes: `User`, `WatchItem`, `PriceSnapshot` จาก Task 2
- Produces:
  - `interface KV { get(key: string): Promise<string | null>; set(key: string, value: string): Promise<void>; del(key: string): Promise<void>; keys(prefix: string): Promise<string[]> }`
  - `class JsonFileStore implements KV` (constructor `dir: string` — สร้าง dir ถ้าไม่มี, ไฟล์ต่อ key ชื่อ base64url(key), atomic write ผ่าน tmp+rename)
  - `class UpstashStore implements KV` (constructor `url, token` — POST `{url}/set/{key}` body `{value}`; GET `{url}/get/{key}` → `{result}` หรือ 404→null; DEL; `keys` วน SCAN cursor จนกลับเป็น "0")
  - `getStore(): KV` — มี `UPSTASH_REDIS_REST_URL`+`TOKEN` → Upstash, ไม่มี → `JsonFileStore(process.env.DATA_DIR ?? "data")`
  - typed helpers (ใช้ getStore ข้างใน, ทำ serialize เอง): `getUser(name): Promise<User | null>`, `putUser(u: User): Promise<void>` (อัปเดต `userindex` = JSON array ชื่อผู้ใช้ด้วย), `listUserNames(): Promise<string[]>`, `getWatch(name): Promise<WatchItem[]>` (default `[]`), `putWatch(name, items): Promise<void>`, `getPrice(symbol): Promise<PriceSnapshot | null>`, `putPrice(s): Promise<void>`, `get/setLastCheckAt(): Promise<number>`, `bumpPinFails(name): Promise<number>` / `clearPinFails(name): Promise<void>` (`pinfail:{name}` เก็บ `{n, ts}`)

- [ ] **Step 1: เขียน test ล้ม**

JsonFileStore ใน tmp dir (`mkdtempSync(join(os.tmpdir(), "sa-"))`): set→get roundtrip, get key ที่ไม่มี→null, del→get null, keys("user:") กรองเฉพาะ prefix, สร้าง instance ใหม่ชี้ dir เดิม → ข้อมูลยังอยู่ (persist)
UpstashStore: stub `global.fetch` — set เรียก POST `{url}/set/k` ถูก URL+body; get ตอบ `{result:"\"v\""}` → "v", ตอบ status 404 → null; keys: mock SCAN ตอบ cursor "3" แล้วรอบสอง cursor "0" พร้อม keys 2 ชุด → ได้ครบ

- [ ] **Step 2: Run ให้แดง** → FAIL module not found
- [ ] **Step 3: Implement** — ตาม Interfaces; Upstash key path ต้อง encode ด้วย `encodeURIComponent(key)` ทุกครั้ง (key มี `:` ชัดเจน)
- [ ] **Step 4: Run ให้เขียว**
- [ ] **Step 5: Commit** — `git commit -m "feat: KV store with Upstash and JSON file backends"`

---

### Task 4: กรอบเวลาตลาด

**Files:**
- Create: `src/lib/market.ts`
- Test: `src/lib/market.test.ts`

**Interfaces:**
- Produces: `isExtendedWindow(date: Date): boolean` — true เมื่ออยู่ในกรอบ Pre→จบ Post ของตลาดสหรัฐฯ = ทุกวัน 09:00–24:00 UTC และ 00:00–01:00 UTC ของวันถัดไป เริ่มอาทิตย์ 09:00 UTC จบเสาร์ 01:00 UTC (ครอบ 16:00–08:00 เวลาไทย)

- [ ] **Step 1: เขียน test ล้ม** (ใช้ `new Date("...Z")` fix เวลาไว้)

```ts
import { isExtendedWindow } from "./market"
it("อาทิตย์ 09:00 UTC (16:00 ICT pre-market เปิด)", () => expect(isExtendedWindow(new Date("2026-12-20T09:00:00Z"))).toBe(true))
it("อาทิตย์ 02:30 UTC (ก่อนเปิด)", () => expect(isExtendedWindow(new Date("2026-12-20T02:30:00Z"))).toBe(false))
it("ศุกร์ 22:00 UTC (05:00 ICT เสาร์ ยัง post)", () => expect(isExtendedWindow(new Date("2026-12-18T22:00:00Z"))).toBe(true))
it("เสาร์ 00:30 UTC (07:30 ICT หาง post ศุกร์)", () => expect(isExtendedWindow(new Date("2026-12-19T00:30:00Z"))).toBe(true))
it("เสาร์ 03:00 UTC (ตลาดปิดทั้งวัน)", () => expect(isExtendedWindow(new Date("2026-12-19T03:00:00Z"))).toBe(false))
it("เสาร์ 15:00 UTC", () => expect(isExtendedWindow(new Date("2026-12-19T15:00:00Z"))).toBe(false))
it("จันทร์ 08:59 UTC ยังไม่เปิด", () => expect(isExtendedWindow(new Date("2026-12-21T08:59:00Z"))).toBe(false))
```

- [ ] **Step 2: Run ให้แดง**
- [ ] **Step 3: Implement** — คำนวณจาก `getUTCDay/getUTCHours/getUTCMinutes` ตามนิยามใน Interfaces; ตัวเลือกมีเท่านี้ไม่ต้อง library
- [ ] **Step 4: Run ให้เขียว** · **Step 5: Commit** `feat: market window predicate`

---

### Task 5: ดึงราคา yahoo-finance2

**Files:**
- Create: `src/lib/quotes.ts`
- Test: `src/lib/quotes.test.ts`

**Interfaces:**
- Consumes: `PriceSnapshot`
- Produces:
  - `pickEffectivePrice(q: { regularMarketPrice?: number | null; preMarketPrice?: number | null; postMarketPrice?: number | null }): { price: number | null; source: "pre" | "post" | "regular" }` — PRE→preMarketPrice ?? regular; POST/POSTPOST→postMarketPrice ?? regular; อื่นๆ→regular
  - `async fetchSnapshots(symbols: string[]): Promise<PriceSnapshot[]>` — เรียงตามลำดับ input, `yahooFinance.quote(symbol)` ตัวละครั้ง, ล้มเหลว retry 1 ครั้ง, ยังล้ม → snapshot `{ price: null, marketState: "ERROR", alertable: false, ... }`; snapshot จริง: `marketState` จาก quote, `alertable = marketState !== "CLOSED"`, `changePercent = regularMarketChangePercent ?? null`, `currency` จาก quote, `updatedAt = Date.now()`

- [ ] **Step 1: เขียน test ล้ม**

pickEffectivePrice: PRE มี preMarketPrice→ใช้ pre; PRE ไม่มี→regular; POST→post; REGULAR→regular; ทุกอย่าง null→null
fetchSnapshots: `vi.mock("yahoo-finance2", () => ({ default: { quote: vi.fn() } }))` — กรณี (1) quote ตอบ pre ตอน PRE state → snapshot price จาก pre, alertable true; (2) quote โยน error ทั้ง 2 ครั้ง → ได้ snapshot price null alertable false และ array ครบตาม input; (3) โยนครั้งแรกสำเร็จครั้งสอง (retry) → ได้ราคาปกติ

- [ ] **Step 2: Run ให้แดง** · **Step 3: Implement** (await import yahoo-finance2 ข้างใน, requestTimeout option ตาม default) · **Step 4: Run ให้เขียว**
- [ ] **Step 5: Commit** `feat: quote fetching with pre/post effective price`

---

### Task 6: Alert evaluator (หัวใจของระบบ)

**Files:**
- Create: `src/lib/alerts.ts`
- Test: `src/lib/alerts.test.ts`

**Interfaces:**
- Consumes: `Target`, `WatchItem`, `PriceSnapshot`, `COOLDOWN_MS`
- Produces:
  - `evaluateTarget(target: Target, price: number, now: number, cooldownMs: number = COOLDOWN_MS): { fire: boolean; patch: Partial<Target> | null }` — pure, ไม่แก้ input
  - `interface FiredAlert { userName: string; symbol: string; target: Target; price: number }`
  - `evaluateAll(all: { name: string; items: WatchItem[] }[], snaps: Map<string, PriceSnapshot>, now: number): { updated: { name: string; items: WatchItem[] }[]; fires: FiredAlert[] }` — ข้าม symbol ที่ snapshot `price == null || !alertable`; patch ทุกกรณี (รวม un-acknowledge) ต้องกลับเป็น watches ฉบับใหม่

- [ ] **Step 1: เขียน test ล้ม**

```ts
const t = (over: Partial<Target> = {}): Target => ({ id: "t1", direction: "above", price: 95, lastFiredAt: null, acknowledged: false, ...over })
it("แตะครั้งแรก → ยิง + จำเวลา", () => { const r = evaluateTarget(t(), 95.2, 1000); expect(r.fire).toBe(true); expect(r.patch?.lastFiredAt).toBe(1000) })
it("แตะที่จุดพอดี (>=) ก็ยิง", () => expect(evaluateTarget(t(), 95, 1000).fire).toBe(true))
it("ยังไม่ถึงเป้า → ไม่ยิง ไม่ patch", () => { const r = evaluateTarget(t(), 94.9, 1000); expect(r.fire).toBe(false); expect(r.patch).toBeNull() })
it("ยิงไปแล้ว ยังไม่ครบ cooldown → เงียบ", () => expect(evaluateTarget(t({ lastFiredAt: 1000 }), 96, 1000 + COOLDOWN_MS - 1).fire).toBe(false))
it("ครบ cooldown และยังแตะ → ยิงซ้ำ", () => expect(evaluateTarget(t({ lastFiredAt: 1000 }), 96, 1000 + COOLDOWN_MS).fire).toBe(true))
it("acknowledged แล้วแตะอยู่ → เงียบ", () => expect(evaluateTarget(t({ lastFiredAt: 1000, acknowledged: true }), 96, 99999).fire).toBe(false))
it("ราคาถอย → ถอน acknowledged อัตโนมัติ", () => { const r = evaluateTarget(t({ acknowledged: true }), 94, 99999); expect(r.patch).toEqual({ acknowledged: false }) })
it("direction below: ลงมาถึง (<=) ยิง / ราคาสูงกว่าไม่ยิง", () => { expect(evaluateTarget(t({ direction: "below", price: 80 }), 80, 1).fire).toBe(true); expect(evaluateTarget(t({ direction: "below", price: 80 }), 81, 1).fire).toBe(false) })
```

`evaluateAll`: ผู้ใช้ 2 คนแชร์ symbol NBIS + มีหุ้น DEAD ที่ snapshot null → fires มีเฉพาะคนแตะ, `updated` มี patch, หุ้น DEAD ไม่มีผล, input array ไม่ถูกแก้ (deep-freeze ก่อนเรียก)

- [ ] **Step 2: Run ให้แดง** · **Step 3: Implement** ตามกติกาใน Interfaces (ลำดับเช็ค: touched → !acknowledged → cooldown) · **Step 4: Run ให้เขียว**
- [ ] **Step 5: Commit** `feat: alert evaluation with cooldown and acknowledge`

---

### Task 7: Bark sender

**Files:**
- Create: `src/lib/bark.ts`
- Test: `src/lib/bark.test.ts`

**Interfaces:**
- Consumes: `Target`, `PriceSnapshot`
- Produces:
  - `sendBark(barkKey: string, o: { title: string; body: string; sound?: string; level?: "critical" | "timeSensitive" | "active"; volume?: number }): Promise<boolean>` — POST JSON ไป `${process.env.BARK_ENDPOINT ?? "https://api.day.app"}/${barkKey}` body `{ title, body, sound, level, volume }`; catch หรือ !res.ok → false
  - `alertTitle(symbol: string, target: Target): string` — above: `"🔔 {SYMBOL} ถึง ${price} แล้ว"`, below: `"🔔 {SYMBOL} ลงมาถึง ${price} แล้ว"` (price `.toFixed(2)`)
  - `alertBody(snap: PriceSnapshot, firedAt: number): string` — `"ราคาตอนนี้ {price.toFixed(2)} ({PRE-market|Post-market|ตลาดปกติ}) เวลา {HH:mm น. ตามเวลาไทย}"` เวลาจาก `Intl.DateTimeFormat("th-TH", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Bangkok" })`

- [ ] **Step 1: เขียน test ล้ม**

stub `global.fetch`: เรียกแล้ว URL/body ถูก (มี `level:"critical"`, `volume:10`, `sound` ที่ส่ง); fetch โยน → false; res.ok=false → false; alertTitle ทั้ง above/below ตรง string เป๊ะ; alertBody ใส่ pre-market state → มีคำ "Pre-market"

- [ ] **Step 2: Run ให้แดง** · **Step 3: Implement** · **Step 4: Run ให้เขียว**
- [ ] **Step 5: Commit** `feat: bark push sender`

---

### Task 8: Session helper + auth routes

**Files:**
- Create: `src/lib/http.ts`, `src/app/api/auth/login/route.ts`, `src/app/api/auth/logout/route.ts`
- Test: `src/lib/http.test.ts`, `src/app/api/auth/login/route.test.ts`

**Interfaces:**
- Consumes: crypto (Task 2), store (Task 3)
- Produces:
  - `parseCookies(req: Request): Record<string, string>`
  - `currentUser(req: Request): Promise<User | null>` — อ่าน `sa_session` → `verifySession(token, process.env.APP_SECRET)` → `getUser(name)`; ไม่มี/เพี้ยน → null (ไม่โยน)
  - `unauthorized(): Response` — 401 `{"error":"กรุณาเข้าสู่ระบบ"}`
  - `POST /api/auth/login` body `{ name, pin, signupCode? }` — ผู้ใช้ใหม่: ต้องมี `signupCode === process.env.SIGNUP_CODE` (env ไม่ตั้ง → 400 `"ตั้งค่า SIGNUP_CODE ก่อนเปิดสมัคร"`), สร้าง User (barkKey "", sound "bell"), ตอบ 201 + Set-Cookie; ผู้ใช้เดิม: `verifyPin` ผิด → 401 + `bumpPinFails` ครบ 5 → 429 `"ลองบ่อยเกิน รอ 5 นาที"`; ถูก → `clearPinFails`, 200 + Set-Cookie `sa_session=...; HttpOnly; SameSite=Lax; Path=/; Max-Age=34560000`
  - `POST /api/auth/logout` → 200 + Set-Cookie ล้าง (Max-Age=0)
  - ทุก route: `export const runtime = "nodejs"`

- [ ] **Step 1: เขียน test ล้ม**

http: cookie ถูกต้อง (sign ด้วย APP_SECRET test ตั้ง process.env.APP_SECRET ก่อน) → ได้ User; ไม่มี cookie → null; cookie ปลอม → null
login route (เรียก handler ตรงๆ ด้วย `new Request("http://x/api/auth/login", { method: "POST", body: JSON.stringify(...) })`, env `DATA_DIR` ชี้ tmp, `SIGNUP_CODE="FRIENDS123"`): สมัครถูกโค้ด → 201 มี Set-Cookie sa_session; โค้ดผิด → 400; ไม่ส่งโค้ด → 400; login PIN ถูก → 200; PIN ผิด 5 ครั้งติด → ครั้งที่ 6 ได้ 429; สมัครชื่อซ้ำ → 400

- [ ] **Step 2: Run ให้แดง** · **Step 3: Implement** — route เป็น thin wrapper เรียก lib เท่านั้น · **Step 4: Run ให้เขียว**
- [ ] **Step 5: Commit** `feat: auth with pin rate limit and signup code`

---

### Task 9: Data routes (state / watch / target / profile)

**Files:**
- Create: `src/app/api/state/route.ts`, `src/app/api/watch/route.ts`, `src/app/api/target/route.ts`, `src/app/api/profile/route.ts`
- Test: `src/app/api/state/route.test.ts`, `src/app/api/watch/route.test.ts`, `src/app/api/target/route.test.ts`

**Interfaces:**
- Consumes: `currentUser`/`unauthorized` (Task 8), store (Task 3)
- Produces (ทุก route ตรวจ session ก่อน, `runtime = "nodejs"`):
  - `GET /api/state` → `{ user: { name, barkKeyMasked, sound }, watches: WatchItem[], prices: Record<string, PriceSnapshot | null>, serverTime: number }` — ราคามาจาก `getPrice` (cache ที่ `/api/check` เขียนไว้ ไม่ยิง Yahoo เอง), `barkKeyMasked` = 4 ตัวท้าย (สั้นกว่านั้น → `"****"`)
  - `POST /api/watch { symbol }` → เพิ่ม `{ id: randomUUID(), symbol: UPPERCASE, targets: [] }` (ซ้ำในผู้ใช้ → 400); `DELETE /api/watch { watchId }`
  - `POST /api/target { watchId, direction, price }` → เพิ่ม target; `PATCH /api/target { targetId, acknowledged?: true, price?: number, direction?: Direction }` — ส่ง acknowledged → set; ส่ง price/direction → **reset `lastFiredAt=null, acknowledged=false`** (re-arm ตาม design); `DELETE /api/target { targetId }`
  - `PATCH /api/profile { barkKey?, sound? }`
  - การ validation: symbol `/^[A-Z.\-]{1,10}$/` (uppercase ก่อนเช็ค), `price > 0 && isFinite`, direction ∈ enum — ผิด → 400 ข้อความไทย

- [ ] **Step 1: เขียน test ล้ม**

(seed ผู้ใช้ใน tmp store, ส่ง Request พร้อม cookie จริงที่ sign ไว้): GET state ของ user A ไม่เห็น watch ของ B; ไม่มี cookie → 401; POST watch "nBis" → กลายเป็น "NBIS"; symbol ผิดรูป ("ABC$" / ยาวเกิน) → 400; POST target direction ไม่ถูก → 400; PATCH target `{price: 90}` ตอน `lastFiredAt=123, acknowledged=true` → กลายเป็น `null/false` (Review Focus #2); PATCH `{acknowledged: true}` → true; DELETE target/watch หายจริง; PATCH profile barkKey → state ครั้งถัดไป barkKeyMasked แสดง 4 ตัวท้าย

- [ ] **Step 2: Run ให้แดง** · **Step 3: Implement** · **Step 4: Run ให้เขียว**
- [ ] **Step 5: Commit** `feat: crud routes for watches targets profile`

---

### Task 10: `/api/check` — หัวจักรครอล

**Files:**
- Create: `src/app/api/check/route.ts`
- Test: `src/app/api/check/route.test.ts`

**Interfaces:**
- Consumes: ทุก lib ก่อนหน้า (`isExtendedWindow`, `fetchSnapshots`, `evaluateAll`, `sendBark`, `alertTitle/alertBody`, store)
- Produces: `POST /api/check` →
  - auth: header `x-cron-secret === process.env.CRON_SECRET` **หรือ** session cookie (ปุ่มมือ)
  - ถ้ามาทาง cron-secret และ `!isExtendedWindow(new Date())` → `200 {skipped:"window"}`
  - flow: `listUserNames` → รวม unique symbols → `fetchSnapshots` → `putPrice` ทุกตัว → `evaluateAll` → `putWatch` ทุกผู้ใช้ที่มี patch → **ยิง Bark** (`sendBark(user.barkKey, { title: alertTitle, body: alertBody, sound: user.sound, level: "critical", volume: 10 })` เฉพาะผู้ใช้ที่มี barkKey, แบบ Promise.allSettled) → `setLastCheckAt(Date.now())`
  - ตอบ `{ checked: <n symbols>, fired: <n alerts>, barkErrors: <n fails> }`
  - `export const runtime = "nodejs"; export const maxDuration = 60;`

- [ ] **Step 1: เขียน test ล้ม**

(`vi.mock` ทั้ง `@/lib/quotes` ให้ `fetchSnapshots` คืนค่า fix ต่อ scenario และ `@/lib/bark` เก็บ calls; env DATA_DIR tmp + CRON_SECRET): (1) cron-secret + mock เวลาในกรอบ (`vi.setSystemTime` ให้เป็นจันทร์ 10:00 UTC) + seed ผู้ใช้มีเป้า above 95 ราคา mock 96 → fired 1, bark ถูกเรียก 1 ครั้งมี `level:"critical"`, `putWatch` เห็น `lastFiredAt` ใหม่; (2) เรียกซ้ำทันทีเวลาเดิม → fired 0; (3) `vi.setSystemTime` ออกนอกกรอบ + cron-secret → `{skipped:"window"}` และไม่ยิง fetch; (4) นอกกรอบแต่ใช้ cookie → ยังทำงาน; (5) ไม่มี secret/cookie → 401; (6) mock bark ให้ reject → คำตอบ `barkErrors:1` แต่ `lastFiredAt` ยังถูก persist (Review Focus #3); (7) มี symbol ที่ mock price null → ไม่ตกไม่ยิง (Review Focus #1)

- [ ] **Step 2: Run ให้แดง** · **Step 3: Implement** — สำคัญ: persist `putWatch` ก่อนยิง Bark เสมอ · **Step 4: Run ให้เขียว**
- [ ] **Step 5: Commit** `feat: price check endpoint with alert firing`

---

### Task 11: Test alert route

**Files:**
- Create: `src/app/api/test-alert/route.ts`
- Test: `src/app/api/test-alert/route.test.ts`

**Interfaces:**
- Consumes: `currentUser`, `sendBark`
- Produces: `POST /api/test-alert` → `sendBark(user.barkKey, { title: "🧪 ทดสอบระบบปลุก", body: "ถ้าเห็นแจ้งเตือนนี้ = ปลุกได้แน่นอน", sound: user.sound, level: "critical", volume: 10 })` → `{ok: boolean}`; ยังไม่กรอก barkKey → 400 `"กรอกคีย์ Bark ก่อน"`

- [ ] **Step 1: test ล้ม** (mock bark, seed ผู้ใช้มี/ไม่มี barkKey) · **Step 2: แดง** · **Step 3: implement** · **Step 4: เขียว** · **Step 5: Commit** `feat: test alert endpoint`

---

### Task 12: UI ทั้งหมด + PWA

**Files:**
- Create: `src/app/manifest.ts`, `scripts/make-icons.mjs`, `src/app/login/page.tsx`, `src/components/Dashboard.tsx`, `src/components/StockCard.tsx`, `src/components/ProfileSheet.tsx`
- Modify: `src/app/layout.tsx` (PWA meta), `src/app/page.tsx` (server component ตรวจ session → redirect `/login`, render Dashboard)

**Interfaces:**
- Consumes: ทุก API route จาก Task 8–11
- Produces:
  - `manifest.ts`: name "หน้าเฝ้าหุ้น", display "standalone", theme/background `#0a0a0a`, icons 192/512 (`purpose: "any maskable"`)
  - `scripts/make-icons.mjs`: inline SVG (พื้น `#0a0a0a` + แท่งเทียนเขียว/แดงเรียบง่าย 3 แท่ง) → sharp → `public/icon-192.png`, `public/icon-512.png`, `public/apple-touch-icon.png` (180) — รันครั้งเดียวแล้ว commit รูป
  - `layout.tsx`: `<meta name="apple-mobile-web-app-capable" content="yes">`, `theme-color #0a0a0a`, link icon/manifest (apple-touch-icon ด้วย)
  - `login/page.tsx` (client): ฟอร์ม ชื่อ + PIN + toggle "สมัครใหม่" (เพิ่มช่องรหัสสมัคร) → `POST /api/auth/login` → `location.href = "/"`; แสดง error จาก response
  - `Dashboard.tsx` (client): state จาก `GET /api/state` ทุก 30 วินาที (`setInterval`); จัดการฟอร์มทั้งหมดผ่าน fetch; ปุ่ม (copy ตาม design): **"เพิ่มหุ้น"**, **"เช็คราคาเดี๋ยวนี้"** (POST /api/check ด้วย cookie แล้ว refetch state), **"ทดสอบแจ้งเตือน"**, **"รับทราบ"** (ต่อเป้าที่แตะอยู่ — ไฮไลท์ `ring-1 ring-emerald-500`), **"ออกจากระบบ"**
  - `StockCard.tsx`: symbol, ราคา `.toFixed(2)` ตัวใหญ่, badge PRE/POST/ตลาดปกติ/ปิด, changePercent (+เขียว/−แดง), รายการเป้า + สถานะ (แตะอยู่/รอ), ปุ่มเพิ่ม/ลบเป้า, ลบหุ้น (confirm ด้วย `confirm()`)
  - `ProfileSheet.tsx`: แก้คีย์ Bark + เสียง (dropdown: bell, alarm, anticipate, bells … 5-6 เสียงของ Bark), ปุ่มทดสอบ, barkKey โชว์ masked

- [ ] **Step 1: สร้างไอคอน** — `node scripts/make-icons.mjs` → verify `ls public/*.png` เห็น 3 ไฟล์
- [ ] **Step 2: เขียน manifest + layout meta + login page**
- [ ] **Step 3: เขียน page.tsx + Dashboard + StockCard + ProfileSheet**
- [ ] **Step 4: ตรวจสอบ**

Run: `npm run build && npx vitest run`
Expected: build ผ่าน, test ทั้งหมดยังเขียว; แล้ว `npm run dev` + curl: `/login` → 200, `/` (ไม่มี cookie) → 307 ไป /login

- [ ] **Step 5: Commit** `feat: dark minimal UI with PWA support`

---

### Task 13: GitHub Actions + README

**Files:**
- Create: `.github/workflows/check-prices.yml`, `.github/workflows/keep-alive.yml`, `README.md`
- Modify: `.env.example` (ถ้ายังขาดอะไร)

**Interfaces:**
- Consumes: `/api/check` + `isExtendedWindow` rule จาก Task 4
- Produces:
  - `check-prices.yml`: `on.schedule: cron "*/5 * * * *"` + `workflow_dispatch`; job เดียว ubuntu-latest, ขั้นตอน: (1) bash filter เวลา UTC ใช้กติกาเดียวกับ Task 4 — ถ้าไม่อยู่ในกรอบ `exit 0` เงียบๆ:

```bash
dow=$(date -u +%w)
min=$(( 10#$(date -u +%H) * 60 + 10#$(date -u +%M) ))
in_daily_tail() { [ "$min" -lt 60 ] && [ "$dow" -ge 1 ] && [ "$dow" -le 6 ]; }
in_daily_head() { [ "$min" -ge 540 ] && [ "$dow" -le 5 ]; }
in_daily_head || in_daily_tail || exit 0
```

  (2) `curl -fsS -X POST -m 55 -H "x-cron-secret: ${{ secrets.CRON_SECRET }}" "${{ secrets.APP_URL }}/api/check"` — ไม่มี checkout (ประหยัดเวลา)
  - `keep-alive.yml`: `permissions: contents: write`, schedule `cron "23 3 2 * *"` + dispatch; checkout → `git commit --allow-empty -m "chore: keep-alive" && git push`
  - `README.md` (ไทย กระชับ): ภาพรวม/สถาปัตยกรรมสั้น, ลงแพ็กเกจ+รัน local, ตั้ง Upstash (สร้าง database → copy REST URL/TOKEN), deploy Vercel (import repo + env: `APP_SECRET` `CRON_SECRET` `SIGNUP_CODE` `UPSTASH_*`), GitHub Secrets (`APP_URL` `CRON_SECRET`), ตั้ง iPhone (โหลด Bark → กอปคีย์ → กรอกใน ProfileSheet → กดทดสอบ; Safari → เพิ่มไปที่หน้าจอโฮม), วิธีเพิ่มเพื่อน (แจก SIGNUP_CODE), ข้อจำกัด (cron อาจช้าไม่กี่นาที, ราคาจาก Yahoo อาจ delay, ใช้เพื่อการแจ้งเตือนไม่ใช่การซื้อขายอัตโนมัติ)

- [ ] **Step 1: เขียน workflows + README**
- [ ] **Step 2: ตรวจ YAML** — Run: `npx --yes js-yaml .github/workflows/check-prices.yml .github/workflows/keep-alive.yml` → ไม่ error
- [ ] **Step 3: Commit** `chore: cron workflows and README`

---

### Task 14: ตรวจรับสุดท้าย

**Files:** Modify: ตามที่พบ

- [ ] **Step 1: รันชุดเต็ม** — `npx vitest run` → ทุก test เขียว (รวม Review Focus ทั้ง 5)
- [ ] **Step 2: build** — `npm run build` → ผ่าน
- [ ] **Step 3: smoke ด้วยมือ** — `npm run dev` → สมัครผู้ใช้ผ่าน UI (SIGNUP_CODE จาก `.env`), เพิ่ม NBIS + เป้าที่ต่ำกว่าราคาปัจจุบัน, กด "เช็คราคาเดี๋ยวนี้" → หน้าเว็บแสดงแตะ + (ถ้ากรอก Bark key จริง) มือถือดัง, กด "รับทราบ" → กดเช็คซ้ำ → เงียบ
- [ ] **Step 4: Commit ค้างทั้งหมด** — `chore: final verification` (ถ้ามี fix ระหว่างทาง แยก commit ตามสาเหตุ)
