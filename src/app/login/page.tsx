"use client"

import { useState } from "react"

export default function LoginPage() {
  const [name, setName] = useState("")
  const [pin, setPin] = useState("")
  const [signupCode, setSignupCode] = useState("")
  const [isSignup, setIsSignup] = useState(false)
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError("")
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(isSignup ? { name, pin, signupCode } : { name, pin }),
      })
      if (res.ok) {
        window.location.href = "/"
        return
      }
      const body = (await res.json().catch(() => ({}))) as { error?: string }
      setError(body.error ?? "เข้าสู่ระบบไม่สำเร็จ")
    } catch {
      setError("เชื่อมต่อเซิร์ฟเวอร์ไม่ได้")
    } finally {
      setBusy(false)
    }
  }

  const inputCls =
    "w-full rounded-lg border border-neutral-800 bg-neutral-900 px-3 py-3 text-base text-neutral-100 placeholder-neutral-600 focus:border-emerald-600 focus:outline-none"

  return (
    <main className="mx-auto flex min-h-dvh max-w-[420px] flex-col justify-center p-6">
      <div className="mb-8 text-center">
        <div className="text-4xl">🕯️</div>
        <h1 className="mt-2 text-2xl font-bold">หน้าเฝ้าหุ้น</h1>
        <p className="mt-1 text-sm text-neutral-400">ตัวเตือนราคาหุ้นตอนกลางคืน</p>
      </div>

      <form onSubmit={submit} className="space-y-3">
        <input
          className={inputCls}
          placeholder="ชื่อ (ภาษาอะไรก็ได้)"
          value={name}
          onChange={(e) => setName(e.target.value)}
          autoComplete="username"
        />
        <input
          className={inputCls}
          placeholder="PIN 4-6 หลัก"
          value={pin}
          onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
          inputMode="numeric"
          autoComplete={isSignup ? "new-password" : "current-password"}
        />
        {isSignup && (
          <input
            className={inputCls}
            placeholder="รหัสสมัคร (ขอจากเจ้าของ)"
            value={signupCode}
            onChange={(e) => setSignupCode(e.target.value)}
          />
        )}

        {error && <p className="rounded-lg bg-red-950/60 px-3 py-2 text-sm text-red-300">{error}</p>}

        <button
          type="submit"
          disabled={busy || !name || !pin}
          className="w-full rounded-lg bg-emerald-600 py-3 text-base font-semibold text-white disabled:opacity-40"
        >
          {busy ? "..." : isSignup ? "สมัครและเข้าใช้" : "เข้าสู่ระบบ"}
        </button>

        <button
          type="button"
          onClick={() => {
            setIsSignup(!isSignup)
            setError("")
          }}
          className="w-full py-1 text-sm text-neutral-400 underline"
        >
          {isSignup ? "มีชื่ออยู่แล้ว? เข้าสู่ระบบ" : "เพื่อนใหม่? สมัครด้วยรหัสร่วม"}
        </button>
      </form>
    </main>
  )
}
