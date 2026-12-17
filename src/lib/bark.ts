import type { PriceSnapshot, Target } from "./types"

export interface BarkOptions {
  title: string
  body: string
  sound?: string
  level?: "critical" | "timeSensitive" | "active"
  volume?: number
}

const DEFAULT_ENDPOINT = "https://api.day.app"

/**
 * ยิงแจ้งเตือนเข้า Bark — default คือ critical (เสียงดังแหกโหมดเงียบ/DND ได้)
 * ล้มเหลวไม่โยน คืน false ให้ผู้เรียกนับ errors
 */
export async function sendBark(barkKey: string, o: BarkOptions): Promise<boolean> {
  const endpoint = process.env.BARK_ENDPOINT ?? DEFAULT_ENDPOINT
  try {
    const res = await fetch(`${endpoint.replace(/\/+$/, "")}/${barkKey}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: o.title,
        body: o.body,
        sound: o.sound,
        level: o.level ?? "critical",
        volume: o.volume ?? 10,
      }),
    })
    return res.ok
  } catch {
    return false
  }
}

export function alertTitle(symbol: string, target: Target): string {
  const p = `$${target.price.toFixed(2)}`
  return target.direction === "above" ? `🔔 ${symbol} ถึง ${p} แล้ว` : `🔔 ${symbol} ลงมาถึง ${p} แล้ว`
}

function marketLabel(state: string): string {
  if (state === "PRE") return "Pre-market"
  if (state === "POST" || state === "POSTPOST") return "Post-market"
  return "ตลาดปกติ"
}

export function alertBody(snap: PriceSnapshot, firedAt: number): string {
  const time = new Intl.DateTimeFormat("th-TH", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Bangkok",
  }).format(new Date(firedAt))
  return `ราคาตอนนี้ ${(snap.price ?? 0).toFixed(2)} (${marketLabel(snap.marketState)}) เวลา ${time} น.`
}
