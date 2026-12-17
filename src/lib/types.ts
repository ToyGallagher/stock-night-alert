export type Direction = "above" | "below"

export interface Target {
  id: string
  direction: Direction
  price: number
  lastFiredAt: number | null
  acknowledged: boolean
}

export interface WatchItem {
  id: string
  symbol: string
  targets: Target[]
}

export interface User {
  name: string
  pinHash: string
  barkKey: string
  sound: string
  createdAt: number
}

export interface PriceSnapshot {
  symbol: string
  price: number | null
  marketState: string
  changePercent: number | null
  currency: string
  updatedAt: number
  alertable: boolean
}

export const COOLDOWN_MS = 15 * 60 * 1000
