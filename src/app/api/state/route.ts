import { currentUser, unauthorized } from "@/lib/http"
import { getPrice, getWatch } from "@/lib/store"

export const runtime = "nodejs"

export async function GET(req: Request): Promise<Response> {
  const user = await currentUser(req)
  if (!user) return unauthorized()

  const watches = await getWatch(user.name)
  const prices: Record<string, Awaited<ReturnType<typeof getPrice>>> = {}
  for (const item of watches) {
    prices[item.symbol] = await getPrice(item.symbol)
  }

  return Response.json({
    user: {
      name: user.name,
      barkKeyMasked: user.barkKey.length >= 4 ? user.barkKey.slice(-4) : "****",
      sound: user.sound,
    },
    watches,
    prices,
    serverTime: Date.now(),
  })
}
