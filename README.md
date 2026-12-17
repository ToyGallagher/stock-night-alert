# หน้าเฝ้าหุ้น — Stock Night Alert 🕯️

เว็บแอพมืดมินิมอล ไว้ตื่นมาขาย/ซื้อหุ้นสหรัฐฯ ตอนกลางคืน — ดูราคาล่าสุด (รวม Pre/Post-market),
ตั้งราคาเป้าหมายต่อคน แล้วพอราคาแตะเป้า ระบบยิงแจ้งเตือน **เสียงดังแหกโหมดเงียบ** เข้า iPhone ผ่าน
แอพ [Bark](https://bark.day.app) — ปลุกได้แม้ตีสอง

## มันทำงานยังไง

```
iPhone (เว็บลงหน้าจอโฮม + แอพ Bark) ──ตั้งค่า/ดูราคา──▶ Next.js บน Vercel
                                                        │  อ่าน/เขียน Upstash Redis
GitHub Actions (ทุก 5 นาที เฉพาะช่วงตลาดเปิด) ──▶ /api/check ── ดึงราคา Yahoo ── ยิง Bark critical
```

- ผู้ใช้แยกคนด้วย ชื่อ + PIN (สมัครต้องมีรหัสร่วม) ข้อมูลแยกสนิท มองไม่เห็นของกัน
- เป้าหมายมีทั้ง "ขึ้นถึง X" และ "ลงมาถึง Y" ต่อหุ้นกี่เป้าก็ได้
- พอแตะเป้า: ยิงซ้ำทุก 15 นาที **จนกว่าจะกด "รับทราบ"** หรือราคาถอยกลับ — กันหลับผ่าน
- แจ้งเตือนใช้ `level=critical` ของ Bark = เสียงดังแม้มือถืออยู่โหมดสั่น + Sleep Focus

## ลงแพ็กเกจและรันในเครื่อง

ต้องมี Node 20+

```bash
npm install
cp .env.example .env   # แล้วเปิดแก้ค่าด้านล่าง
npm run dev            # http://localhost:3000
```

รันแบบไม่ตั้ง Upstash เลยก็ได้ — ข้อมูลจะเก็บเป็นไฟล์ใน `data/` อัตโนมัติ (เหมาะลองเล่น)

ตัวแปรที่ต้องตั้ง (ใน `.env`):

| ตัวแปร | คืออะไร |
|---|---|
| `APP_SECRET` | รหัสเซ็น session — สุ่มยาวๆ เช่น `openssl rand -hex 32` |
| `CRON_SECRET` | secret ที่ GitHub Actions ใช้ยิง `/api/check` — สุ่มอีกตัว |
| `SIGNUP_CODE` | รหัสร่วมสำหรับสมัครผู้ใช้ใหม่ (แจกเพื่อน) |
| `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` | ถ้าว่างทั้งคู่ = ใช้ไฟล์ `data/` |

ทดสอบ: `npm test`

## ตั้ง Upstash Redis (ฟรี)

1. สมัคร [upstash.com](https://upstash.com) → Create Database (ภูมิภาคไหนก็ได้ เลือก Global หรือใกล้ Vercel  region)
2. หน้า database จะมี **REST API** section — กอป `UPSTASH_REDIS_REST_URL` และ `UPSTASH_REDIS_REST_TOKEN` ไปใส่ env

## Deploy ขึ้น Vercel (ฟรี)

1. Push repo นี้ขึ้น GitHub (**ตั้งเป็น public** — Actions ฟรีไม่จำกัด; private จะเกินโควตา 2,000 นาที/เดือนเพราะครอลทุก 5 นาที)
2. [vercel.com](https://vercel.com) → Add New Project → Import repo นี้ (Next.js จะถูก detect อัตโนมัติ)
3. ตั้ง Environment Variables ให้ครบ: `APP_SECRET`, `CRON_SECRET`, `SIGNUP_CODE`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` → Deploy
4. กลับมาที่ repo บน GitHub → **Settings → Secrets and variables → Actions** → เพิ่ม:
   - `APP_URL` = ลิงก์เว็บจาก Vercel (เช่น `https://stock-night-alert.vercel.app`)
   - `CRON_SECRET` = ค่าเดียวกับที่ตั้งใน Vercel
5. ทดสอบ cron เลยได้: แท็บ Actions → check-prices → Run workflow

## ตั้ง iPhone ของแต่ละคน (ครั้งเดียว)

1. โหลดแอพ **Bark** จาก App Store → เปิด → แอพโชว์ URL เช่น `https://api.day.app/AbCdEf123456`
2. เปิดเว็บของเรา → สมัครด้วยรหัสร่วม → หมวด **"ตั้งค่าแจ้งเตือน (Bark)"** → วางรหัสท้ายสุด (`AbCdEf123456`) → บันทึก
3. กด **"ทดสอบแจ้งเตือน"** — มือถือต้องดังทันทีแม้อยู่โหมดเงียบ (ถ้าไม่ดัง ลองปลดล็อคมือถือแล้วกดใหม่ครั้งแรกๆ)
4. เพิ่มเว็บไปหน้าจอโฮม: เปิดใน **Safari** → ปุ่ม Share → **เพิ่มไปที่หน้าจอโฮม** → ได้ไอคอนเปิดเต็มจอเหมือนแอพ

## วิธีเพิ่มเพื่อน

แจก 2 อย่าง: (1) ลิงก์เว็บ (2) `SIGNUP_CODE` — เพื่อนสมัครเอง ตั้งเป้าเอง รับแจ้งเตือนเฉพาะเป้าของตัวเอง

## ข้อจำกัดที่ควรรู้

- **cron ของ GitHub อาจช้าได้ไม่กี่นาที** ในบางจังหวะที่ระบบหนาแน่น (โดยรวมเชื่อถือได้ แต่ไม่รับประกันวินาทีต่อวินาที)
- **ราคามาจาก Yahoo Finance** — ฟรี แต่อาจ delay เล็กน้อยและไม่มี SLA; หุ้นที่พิมพ์ชื่อผิดจะแสดง "ดึงไม่ได้" และไม่ยิงแจ้งเตือน
- วันหยุดตลาดสหรัฐฯ ระบบเช็ค `marketState` เอง — ไม่ยิงแจ้งเตือนจากข้อมูลค้างวัน
- โปรเจกต์นี้ทำไว้**ปลุกตัวเอง** ไม่ใช่ระบบเทรดอัตโนมัติ — การตัดสินใจซื้อขายเป็นของมนุษย์เสมอ
