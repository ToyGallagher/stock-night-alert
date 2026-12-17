import { cookies } from "next/headers"
import { redirect } from "next/navigation"
import Dashboard from "@/components/Dashboard"
import { verifySession } from "@/lib/crypto"
import { getUser } from "@/lib/store"

export const dynamic = "force-dynamic"

export default async function Home() {
  const secret = process.env.APP_SECRET
  const token = secret ? (await cookies()).get("sa_session")?.value : undefined
  const name = token && secret ? verifySession(token, secret) : null
  if (!name || !(await getUser(name))) redirect("/login")
  return <Dashboard />
}
