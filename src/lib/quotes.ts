import type { PriceSnapshot } from "./types"

interface QuoteLike {
  marketState?: string | null
  regularMarketPrice?: number | null
  preMarketPrice?: number | null
  postMarketPrice?: number | null
  regularMarketChangePercent?: number | null
  currency?: string | null
}

/**
 * เลือก "ราคาที่ใช้เช็คเป้า" ตามช่วงเวลา:
 * Pre-market → ใช้ preMarketPrice, Post-market → postMarketPrice, ชั่วโมงปกติ → regular
 * (fallback เป็น regular เสมอเมื่อราคา extended ไม่มี)
 */
export function pickEffectivePrice(q: QuoteLike): {
  price: number | null
  source: "pre" | "post" | "regular"
} {
  const state = q.marketState ?? ""
  if (state === "PRE") {
    const p = q.preMarketPrice ?? q.regularMarketPrice ?? null
    return { price: p, source: p != null && q.preMarketPrice != null ? "pre" : "regular" }
  }
  if (state === "POST" || state === "POSTPOST") {
    const p = q.postMarketPrice ?? q.regularMarketPrice ?? null
    return { price: p, source: p != null && q.postMarketPrice != null ? "post" : "regular" }
  }
  return { price: q.regularMarketPrice ?? null, source: "regular" }
}

function errorSnapshot(symbol: string): PriceSnapshot {
  return {
    symbol,
    price: null,
    marketState: "ERROR",
    changePercent: null,
    currency: "",
    updatedAt: Date.now(),
    alertable: false,
  }
}

/** ดึงราคาทีละ symbol (มี retry 1 ครั้ง) — ล้มทั้งคู่ได้ snapshot แบบ ERROR ไม่โยนทิ้ง */
export async function fetchSnapshots(symbols: string[]): Promise<PriceSnapshot[]> {
  // yahoo-finance2 v3: default export เป็น class — ต้องสร้าง instance ก่อนเรียก
  const YahooFinance = (await import("yahoo-finance2")).default
  const yf = new YahooFinance()
  const out: PriceSnapshot[] = []
  for (const symbol of symbols) {
    let quote: QuoteLike | null = null
    for (let attempt = 0; attempt < 2 && quote === null; attempt++) {
      try {
        quote = (await yf.quote(symbol)) as unknown as QuoteLike
      } catch {
        if (attempt === 1) break
      }
    }
    if (!quote) {
      out.push(errorSnapshot(symbol))
      continue
    }
    const { price } = pickEffectivePrice(quote)
    const state = quote.marketState ?? ""
    out.push({
      symbol,
      price,
      marketState: state,
      changePercent: quote.regularMarketChangePercent ?? null,
      currency: quote.currency ?? "",
      updatedAt: Date.now(),
      alertable: state !== "CLOSED",
    })
  }
  return out
}
