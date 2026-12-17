"use client"

import { useCallback, useEffect, useState } from "react"
import StockCard from "./StockCard"
import ProfileSheet from "./ProfileSheet"
import type { PriceSnapshot, WatchItem } from "@/lib/types"

interface StateResponse {
  user: { name: string; barkKeyMasked: string; sound: string }
  watches: WatchItem[]
  prices: Record<string, PriceSnapshot | null>
  serverTime: number
}

const json = (body: unknown): RequestInit => ({
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
})

export default function Dashboard() {
  const [state, setState] = useState<StateResponse | null>(null)
  const [newSymbol, setNewSymbol] = useState("")
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState("")

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/state", { cache: "no-store" })
      if (res.status === 401) {
        window.location.href = "/login"
        return
      }
      if (res.ok) setState((await res.json()) as StateResponse)
    } catch {
      // เงียบไว้ — รอรอบ poll ถัดไป
    }
  }, [])

  useEffect(() => {
    refresh()
    const id = setInterval(refresh, 30_000)
    return () => clearInterval(id)
  }, [refresh])

  const flash = (msg: string) => {
    setNotice(msg)
    setTimeout(() => setNotice(""), 4000)
  }

  const addWatch = async (e: React.FormEvent) => {
    e.preventDefault()
    const symbol = newSymbol.trim().toUpperCase()
    if (!symbol) return
    setBusy(true)
    try {
      const res = await fetch("/api/watch", json({ symbol }))
      const body = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) flash(body.error ?? "เพิ่มไม่ได้")
      else setNewSymbol("")
      await refresh()
    } finally {
      setBusy(false)
    }
  }

  const call = async (path: string, body: unknown, method: "POST" | "PATCH" | "DELETE" = "POST") => {
    const res = await fetch(path, { ...json(body), method })
    if (!res.ok) {
      const b = (await res.json().catch(() => ({}))) as { error?: string }
      flash(b.error ?? "ทำรายการไม่สำเร็จ")
    }
    await refresh()
  }

  const checkNow = async () => {
    setBusy(true)
    try {
      const res = await fetch("/api/check", { method: "POST" })
      const body = (await res.json().catch(() => ({}))) as { skipped?: string; checked?: number; fired?: number }
      if (body.skipped) flash("ตลาดปิดอยู่ (กดมือยังเช็คให้อยู่)")
      else flash(`เช็คแล้ว: ${body.checked ?? 0} หุ้น · ยิงแจ้งเตือน ${body.fired ?? 0} รายการ`)
      await refresh()
    } finally {
      setBusy(false)
    }
  }

  const testAlert = async () => {
    const res = await fetch("/api/test-alert", { method: "POST" })
    if (res.status === 400) flash("กรอกคีย์ Bark ก่อน ในหมวดตั้งค่าแจ้งเตือน")
  }

  const logout = async () => {
    await fetch("/api/auth/logout", { method: "POST" })
    window.location.href = "/login"
  }

  const saveProfile = async (patch: { barkKey?: string; sound?: string }) => {
    const res = await fetch("/api/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    })
    if (!res.ok) throw new Error("save failed")
    await refresh()
  }

  if (!state) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-[420px] items-center justify-center p-4 text-neutral-500">
        กำลังโหลด...
      </main>
    )
  }

  return (
    <main className="mx-auto min-h-dvh max-w-[420px] p-4 pb-16">
      <header className="mb-4 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold">หน้าเฝ้าหุ้น</h1>
          <p className="text-xs text-neutral-500">สวัสดี {state.user.name} · อัปเดตอัตโนมัติทุก 30 วิ</p>
        </div>
        <button onClick={logout} className="rounded-lg px-3 py-1.5 text-sm text-neutral-400 underline">
          ออกจากระบบ
        </button>
      </header>

      {notice && (
        <p className="mb-3 rounded-lg bg-neutral-800/70 px-3 py-2 text-sm text-neutral-200">{notice}</p>
      )}

      <form onSubmit={addWatch} className="mb-3 flex gap-2">
        <input
          value={newSymbol}
          onChange={(e) => setNewSymbol(e.target.value.toUpperCase())}
          placeholder="เพิ่มหุ้น เช่น NBIS"
          className="min-w-0 flex-1 rounded-lg border border-neutral-800 bg-neutral-900 px-3 py-2.5 text-base placeholder-neutral-600 focus:border-emerald-600 focus:outline-none"
        />
        <button
          type="submit"
          disabled={busy || !newSymbol.trim()}
          className="rounded-lg bg-emerald-600 px-4 text-sm font-semibold text-white disabled:opacity-40"
        >
          เพิ่มหุ้น
        </button>
      </form>

      <button
        onClick={checkNow}
        disabled={busy}
        className="mb-4 w-full rounded-lg border border-neutral-800 bg-neutral-900 py-2.5 text-sm text-neutral-200 disabled:opacity-40"
      >
        ⟳ เช็คราคาเดี๋ยวนี้
      </button>

      <div className="space-y-3">
        {state.watches.map((item) => (
          <StockCard
            key={item.id}
            item={item}
            snap={state.prices[item.symbol] ?? null}
            onAddTarget={(watchId, direction, price) => call("/api/target", { watchId, direction, price })}
            onEditTarget={(targetId, price) => call("/api/target", { targetId, price }, "PATCH")}
            onDeleteTarget={(targetId) => call("/api/target", { targetId }, "DELETE")}
            onAcknowledge={(targetId) => call("/api/target", { targetId, acknowledged: true }, "PATCH")}
            onDeleteWatch={(watchId) => call("/api/watch", { watchId }, "DELETE")}
          />
        ))}
        {state.watches.length === 0 && (
          <p className="rounded-2xl border border-dashed border-neutral-800 p-8 text-center text-sm text-neutral-500">
            ยังไม่มีหุ้น — เพิ่มตัวแรกได้เลย เช่น NBIS
          </p>
        )}
      </div>

      <div className="mt-4">
        <ProfileSheet
          barkKeyMasked={state.user.barkKeyMasked}
          sound={state.user.sound}
          onSave={saveProfile}
          onTest={testAlert}
        />
      </div>
    </main>
  )
}
