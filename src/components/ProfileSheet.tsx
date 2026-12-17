"use client"

import { useState } from "react"

const SOUNDS = ["bell", "alarm", "anticipate", "bells", "birdsong", "bloom", "calypso", "chime"]

interface Props {
  barkKeyMasked: string
  sound: string
  onSave: (patch: { barkKey?: string; sound?: string }) => Promise<void>
  onTest: () => Promise<void>
}

export default function ProfileSheet({ barkKeyMasked, sound, onSave, onTest }: Props) {
  const [open, setOpen] = useState(false)
  const [barkKey, setBarkKey] = useState("")
  const [selSound, setSelSound] = useState(sound)
  const [msg, setMsg] = useState("")
  const [busy, setBusy] = useState(false)

  const save = async () => {
    setBusy(true)
    setMsg("")
    try {
      const patch: { barkKey?: string; sound?: string } = { sound: selSound }
      if (barkKey.trim()) patch.barkKey = barkKey.trim()
      await onSave(patch)
      setBarkKey("")
      setMsg("บันทึกแล้ว ✓")
    } catch {
      setMsg("บันทึกไม่สำเร็จ")
    } finally {
      setBusy(false)
    }
  }

  const test = async () => {
    setBusy(true)
    setMsg("")
    try {
      await onTest()
      setMsg("ยิงทดสอบแล้ว — ดูมือถือหน่อย 🔔")
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="rounded-2xl border border-neutral-800 bg-neutral-900/60 p-4">
      <button onClick={() => setOpen(!open)} className="flex w-full items-center justify-between text-left">
        <span className="font-semibold">🔔 ตั้งค่าแจ้งเตือน (Bark)</span>
        <span className="text-neutral-500">{open ? "▲" : "▼"}</span>
      </button>

      {open && (
        <div className="mt-3 space-y-3">
          <div>
            <label className="text-xs text-neutral-400">
              คีย์ Bark ปัจจุบัน: <span className="font-mono text-neutral-300">...{barkKeyMasked}</span>
            </label>
            <input
              value={barkKey}
              onChange={(e) => setBarkKey(e.target.value)}
              placeholder="วางคีย์ใหม่ถ้าจะเปลี่ยน"
              className="mt-1 w-full rounded-lg border border-neutral-800 bg-neutral-900 px-3 py-2.5 text-sm placeholder-neutral-600 focus:border-emerald-600 focus:outline-none"
            />
            <p className="mt-1 text-[11px] leading-relaxed text-neutral-500">
              เปิดแอพ Bark ใน iPhone → กอป URL ที่แอพโชว์ → เอาเฉพาะรหัสท้ายสุดมาวางที่นี่
            </p>
          </div>

          <div>
            <label className="text-xs text-neutral-400">เสียงแจ้งเตือน</label>
            <select
              value={selSound}
              onChange={(e) => setSelSound(e.target.value)}
              className="mt-1 w-full rounded-lg border border-neutral-800 bg-neutral-900 px-3 py-2.5 text-sm focus:border-emerald-600 focus:outline-none"
            >
              {SOUNDS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          {msg && <p className="text-sm text-emerald-300">{msg}</p>}

          <div className="flex gap-2">
            <button
              onClick={save}
              disabled={busy}
              className="flex-1 rounded-lg bg-neutral-800 py-2.5 text-sm font-semibold text-neutral-100 disabled:opacity-40"
            >
              บันทึก
            </button>
            <button
              onClick={test}
              disabled={busy}
              className="flex-1 rounded-lg bg-emerald-600 py-2.5 text-sm font-semibold text-white disabled:opacity-40"
            >
              ทดสอบแจ้งเตือน
            </button>
          </div>
        </div>
      )}
    </section>
  )
}
