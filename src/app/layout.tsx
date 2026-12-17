import type { Metadata } from "next"
import "./globals.css"

export const metadata: Metadata = {
  title: "หน้าเฝ้าหุ้น — Stock Night Alert",
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="th" className="dark">
      <body>{children}</body>
    </html>
  )
}
