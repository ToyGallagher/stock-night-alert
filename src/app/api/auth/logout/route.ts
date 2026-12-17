import { clearSessionCookie } from "@/lib/http"

export const runtime = "nodejs"

export async function POST(): Promise<Response> {
  return new Response(null, { status: 200, headers: { "Set-Cookie": clearSessionCookie() } })
}
