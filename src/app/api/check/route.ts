import { evaluateAll } from "@/lib/alerts"
import { alertBody, alertTitle, sendBark } from "@/lib/bark"
import { currentUser, unauthorized } from "@/lib/http"
import { isExtendedWindow } from "@/lib/market"
import { fetchSnapshots } from "@/lib/quotes"
import { getWatch, getUser, listUserNames, putPrice, putWatch, setLastCheckAt } from "@/lib/store"

export const runtime = "nodejs"
export const maxDuration = 60

export async function POST(req: Request): Promise<Response> {
  const cronSecret = process.env.CRON_SECRET
  const viaCron = !!cronSecret && req.headers.get("x-cron-secret") === cronSecret

  if (!viaCron) {
    const user = await currentUser(req)
    if (!user) return unauthorized()
  }

  // cron เดินเฉพาะช่วงตลาดเปิด (pre→post) — ปุ่มมือ (cookie) ทำงานได้ทุกเมื่อ
  if (viaCron && !isExtendedWindow(new Date())) {
    return Response.json({ skipped: "window" })
  }

  const names = await listUserNames()
  const all = []
  for (const name of names) {
    all.push({ name, items: await getWatch(name) })
  }

  const symbols = [...new Set(all.flatMap((u) => u.items.map((i) => i.symbol)))]
  const snaps = await fetchSnapshots(symbols)
  const snapMap = new Map(snaps.map((s) => [s.symbol, s]))
  for (const s of snaps) await putPrice(s)

  const now = Date.now()
  const { updated, fires } = evaluateAll(all, snapMap, now)

  // สำคัญ: persist สถานะก่อนยิง Bark เสมอ — bark ล่มก็ต้องไม่ยิงซ้ำรัวในรอบถัดไป
  for (const u of updated) await putWatch(u.name, u.items)

  const results = await Promise.allSettled(
    fires.map(async (f) => {
      const user = await getUser(f.userName)
      if (!user?.barkKey) return { ok: false }
      const snap = snapMap.get(f.symbol)
      const ok = await sendBark(user.barkKey, {
        title: alertTitle(f.symbol, f.target),
        body: snap ? alertBody(snap, f.target.lastFiredAt ?? now) : "",
        sound: user.sound,
        level: "critical",
        volume: 10,
      })
      return { ok }
    }),
  )

  await setLastCheckAt(Date.now())

  return Response.json({
    checked: symbols.length,
    fired: fires.length,
    barkErrors: results.filter((r) => r.status === "fulfilled" && !r.value.ok).length,
  })
}
