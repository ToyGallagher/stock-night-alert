// สร้างไอคอนแอพ (แท่งเทียนเขียว-แดงบนพื้นดำ) — รันครั้งเดียว: node scripts/make-icons.mjs
import sharp from "sharp"
import { mkdirSync } from "node:fs"

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="96" fill="#0a0a0a"/>
  <g>
    <line x1="128" y1="112" x2="128" y2="400" stroke="#10b981" stroke-width="14"/>
    <rect x="96" y="176" width="64" height="144" rx="10" fill="#10b981"/>
    <line x1="256" y1="80" x2="256" y2="336" stroke="#ef4444" stroke-width="14"/>
    <rect x="224" y="128" width="64" height="136" rx="10" fill="#ef4444"/>
    <line x1="384" y1="176" x2="384" y2="448" stroke="#10b981" stroke-width="14"/>
    <rect x="352" y="224" width="64" height="152" rx="10" fill="#10b981"/>
  </g>
</svg>`

mkdirSync("public", { recursive: true })
const buf = Buffer.from(svg)
await sharp(buf).resize(512, 512).png().toFile("public/icon-512.png")
await sharp(buf).resize(192, 192).png().toFile("public/icon-192.png")
await sharp(buf).resize(180, 180).png().toFile("public/apple-touch-icon.png")
console.log("icons → public/icon-512.png, public/icon-192.png, public/apple-touch-icon.png")
