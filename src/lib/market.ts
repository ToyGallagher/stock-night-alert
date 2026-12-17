/**
 * กรอบเวลา "ตลาดเปิด" แบบครอบ Pre-market ถึงจบ Post-market ของตลาดหุ้นสหรัฐฯ
 * = ทุกวัน 09:00–24:00 UTC (16:00–07:00 ตามเวลาไทย) และ 00:00–01:00 UTC ของวันถัดไป
 * เริ่มอาทิตย์ 09:00 UTC จบเสาร์ 01:00 UTC
 */
export function isExtendedWindow(date: Date): boolean {
  const dow = date.getUTCDay() // 0 = อาทิตย์ ... 6 = เสาร์
  const min = date.getUTCHours() * 60 + date.getUTCMinutes()

  // ช่วง "หัววัน": 09:00–23:59 UTC วันอาทิตย์–ศุกร์ (เสาร์ไม่มีเพราะตลาดปิดก่อนหน้านั้นแล้ว)
  const head = min >= 540 && dow <= 5
  // ช่วง "หางวัน": 00:00–00:59 UTC ของวันจันทร์–เสาร์ (เป็นหางของคืนก่อนหน้า)
  const tail = min < 60 && dow >= 1 && dow <= 6

  return head || tail
}
