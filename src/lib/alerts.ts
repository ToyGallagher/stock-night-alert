import { COOLDOWN_MS, type PriceSnapshot, type Target, type WatchItem } from "./types"

export interface FireResult {
  fire: boolean
  patch: Partial<Target> | null
}

/**
 * กติกาการเตือนต่อเป้าเดียว (pure):
 * - ไม่แตะ → เงียบ (ถ้า acknowledged อยู่ → ถอนสถานะ เพื่อรอรอบแตะใหม่)
 * - แตะ + acknowledged → เงียบจนกว่าผู้ใช้จะแก้เป้า หรือราคาถอยแล้วกลับมาแตะใหม่
 * - แตะ + ยังไม่ acknowledged + พ้น cooldown → ยิง และจำเวลาไว้
 */
export function evaluateTarget(
  target: Target,
  price: number,
  now: number,
  cooldownMs: number = COOLDOWN_MS,
): FireResult {
  const touched = target.direction === "above" ? price >= target.price : price <= target.price

  if (!touched) {
    if (target.acknowledged) return { fire: false, patch: { acknowledged: false } }
    return { fire: false, patch: null }
  }
  if (target.acknowledged) return { fire: false, patch: null }

  const since = now - (target.lastFiredAt ?? -Infinity)
  if (since >= cooldownMs) return { fire: true, patch: { lastFiredAt: now } }
  return { fire: false, patch: null }
}

export interface FiredAlert {
  userName: string
  symbol: string
  target: Target
  price: number
}

export interface UserWatches {
  name: string
  items: WatchItem[]
}

/** ประเมินทุกเป้าของทุกผู้ใช้ — คืน watches ฉบับใหม่ (ไม่แก้ input) กับรายการที่ต้องยิงแจ้งเตือน */
export function evaluateAll(
  all: UserWatches[],
  snaps: Map<string, PriceSnapshot>,
  now: number,
): { updated: UserWatches[]; fires: FiredAlert[] } {
  const updated: UserWatches[] = []
  const fires: FiredAlert[] = []

  for (const { name, items } of all) {
    const newItems: WatchItem[] = []
    for (const item of items) {
      const snap = snaps.get(item.symbol)
      if (!snap || snap.price == null || !snap.alertable) {
        newItems.push(item)
        continue
      }
      let changed = false
      const newTargets = item.targets.map((target) => {
        const r = evaluateTarget(target, snap.price as number, now)
        if (!r.patch) return target
        changed = true
        const patched: Target = { ...target, ...r.patch }
        if (r.fire) fires.push({ userName: name, symbol: item.symbol, target: patched, price: snap.price as number })
        return patched
      })
      newItems.push(changed ? { ...item, targets: newTargets } : item)
    }
    updated.push({ name, items: newItems })
  }

  return { updated, fires }
}
