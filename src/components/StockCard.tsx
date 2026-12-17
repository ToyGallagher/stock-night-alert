"use client"

import type { PriceSnapshot, Target, WatchItem } from "@/lib/types"

const fmtTime = (ts: number | null): string =>
  ts == null
    ? ""
    : new Intl.DateTimeFormat("th-TH", { hour: "2-digit", minute: "2-digit" }).format(new Date(ts)) + " น."

function marketBadge(state: string | undefined): { label: string; cls: string } {
  switch (state) {
    case "PRE":
      return { label: "Pre-market", cls: "bg-amber-950 text-amber-300" }
    case "POST":
    case "POSTPOST":
      return { label: "Post-market", cls: "bg-indigo-950 text-indigo-300" }
    case "REGULAR":
      return { label: "ตลาดปกติ", cls: "bg-neutral-800 text-neutral-300" }
    case "CLOSED":
      return { label: "ปิดแล้ว", cls: "bg-neutral-900 text-neutral-500" }
    case "ERROR":
      return { label: "ดึงไม่ได้", cls: "bg-red-950 text-red-300" }
    default:
      return { label: "—", cls: "bg-neutral-900 text-neutral-500" }
  }
}

export function isTouched(target: Target, price: number | null): boolean {
  if (price == null) return false
  return target.direction === "above" ? price >= target.price : price <= target.price
}

interface Props {
  item: WatchItem
  snap: PriceSnapshot | null
  onAddTarget: (watchId: string, direction: "above" | "below", price: number) => void
  onEditTarget: (targetId: string, price: number) => void
  onDeleteTarget: (targetId: string) => void
  onAcknowledge: (targetId: string) => void
  onDeleteWatch: (watchId: string) => void
}

export default function StockCard({ item, snap, onAddTarget, onEditTarget, onDeleteTarget, onAcknowledge, onDeleteWatch }: Props) {
  const price = snap?.price ?? null
  const badge = marketBadge(snap?.marketState)
  const change = snap?.changePercent ?? null

  const addTarget = () => {
    const raw = window.prompt("ราคาเป้าหมาย (USD เช่น 95 หรือ 80.5)")
    if (!raw) return
    const p = Number(raw)
    if (!(p > 0) || !isFinite(p)) {
      window.alert("ราคาไม่ถูกต้อง")
      return
    }
    const direction = window.confirm(`กด OK ถ้า "ขึ้นถึง $${p}" จะเตือน\nกด Cancel ถ้า "ลงมาถึง $${p}" จะเตือน`) ? "above" : "below"
    onAddTarget(item.id, direction, p)
  }

  const editTarget = (t: Target) => {
    const raw = window.prompt("แก้ราคาเป้าหมายเป็น (USD)", String(t.price))
    if (!raw) return
    const p = Number(raw)
    if (!(p > 0) || !isFinite(p)) {
      window.alert("ราคาไม่ถูกต้อง")
      return
    }
    onEditTarget(t.id, p)
  }

  return (
    <div className="rounded-2xl border border-neutral-800 bg-neutral-900/60 p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-bold tracking-wide">{item.symbol}</h2>
            <span className={`rounded-full px-2 py-0.5 text-[11px] ${badge.cls}`}>{badge.label}</span>
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-3xl font-semibold tabular-nums">{price != null ? `$${price.toFixed(2)}` : "—"}</span>
            {change != null && (
              <span className={`text-sm tabular-nums ${change >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                {change >= 0 ? "+" : ""}
                {change.toFixed(2)}%
              </span>
            )}
          </div>
        </div>
        <div className="flex flex-col gap-1">
          <button onClick={addTarget} className="rounded-lg bg-neutral-800 px-3 py-1.5 text-sm text-neutral-200">
            + เป้า
          </button>
          <button
            onClick={() => window.confirm(`ลบ ${item.symbol} ออกจากรายการ?`) && onDeleteWatch(item.id)}
            className="rounded-lg px-3 py-1.5 text-sm text-neutral-500"
          >
            ลบหุ้น
          </button>
        </div>
      </div>

      {item.targets.length > 0 && (
        <ul className="mt-3 space-y-1.5">
          {item.targets.map((t) => {
            const touched = isTouched(t, price)
            const arrow = t.direction === "above" ? "↑ ถึง" : "↓ ลงมาถึง"
            return (
              <li
                key={t.id}
                className={`flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm ${
                  touched && !t.acknowledged ? "bg-emerald-950/40 ring-1 ring-emerald-500" : "bg-neutral-800/50"
                }`}
              >
                <div className="min-w-0">
                  <span className="tabular-nums">
                    {arrow} <b>${t.price.toFixed(2)}</b>
                  </span>
                  <span className="ml-2 text-neutral-400">
                    {touched ? (t.acknowledged ? "รับทราบแล้ว" : "แตะอยู่!") : "รอ..."}
                  </span>
                  {t.lastFiredAt != null && <span className="ml-1 text-neutral-500">· เตือนล่าสุด {fmtTime(t.lastFiredAt)}</span>}
                </div>
                <div className="flex shrink-0 gap-1">
                  {touched && !t.acknowledged && (
                    <button
                      onClick={() => onAcknowledge(t.id)}
                      className="rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white"
                    >
                      รับทราบ
                    </button>
                  )}
                  <button onClick={() => editTarget(t)} className="rounded-lg bg-neutral-800 px-2.5 py-1 text-xs text-neutral-300">
                    แก้
                  </button>
                  <button onClick={() => onDeleteTarget(t.id)} className="rounded-lg px-2 py-1 text-xs text-neutral-500">
                    ลบ
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
