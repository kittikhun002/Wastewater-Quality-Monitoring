# คู่มือการตั้งค่าแจ้งเตือนเข้าแชทส่วนตัว LINE (Real-time + Offline)

ระบบจะส่งการ์ดแจ้งเตือน (**LINE Flex Message**) เข้าแชทส่วนตัวของผู้ใช้ **เฉพาะเมื่อค่า pH / DO ของบ่อหลังบำบัดอยู่นอกช่วงที่ผู้ใช้ตั้งไว้** หรือ **เซ็นเซอร์หลังบำบัดขาดการติดต่อ (Offline)** เท่านั้น *(ค่าปกติไม่ส่ง, ตอนกลับสู่ปกติไม่ส่งข้อความ, และค่าเริ่มต้นจะส่ง 1 ครั้งต่อเหตุการณ์เพื่อไม่ให้เด้งรัวและประหยัดโควต้า LINE ฟรี 300 ข้อความ/เดือน)*

---

## ขั้นที่ 1: รัน SQL สร้างตารางตั้งค่าแจ้งเตือนบน Supabase
1. เปิด **Supabase Dashboard → SQL Editor → New query**
2. คัดลอกเนื้อหาทั้งหมดจากไฟล์ `supabase_line_alerts_setup.sql` แล้วกด **Run**
   *(สร้างเฉพาะ 2 ตารางใหม่ `user_alert_settings` และ `line_alert_logs` ไม่แตะ 4 ตารางเดิมของเซ็นเซอร์)*

---

## ขั้นที่ 2: เอา Channel Access Token จาก LINE Messaging API
> **สำคัญ:** ต้องใช้ **Messaging API Channel** ที่อยู่ภายใต้ **Provider เดียวกัน (`Wastewater Quality`)** กับ LINE Login Channel (`2013114340`) เพื่อให้ `line_user_id` ตรงกัน

1. เข้า [LINE Developers Console](https://developers.line.biz/console/)
2. เลือก Provider **`Wastewater Quality`** → เข้า **Messaging API Channel** (`Wastewater Quality`)
3. ไปที่แท็บ **Messaging API** แล้วเลื่อนลงล่างสุดที่หัวข้อ **Channel access token (long-lived)**
4. กดปุ่ม **Issue** (หรือ Copy ถ้าเคยสร้างไว้แล้ว) เพื่อคัดลอก Token เก็บไว้

---

## ขั้นที่ 3: เพิ่ม Environment Variables บน Vercel (2 ตัว)
เข้าไปที่ **Vercel Dashboard → Project Settings → Environment Variables** แล้วเพิ่ม (เลือกเป็น **Secret** ทั้งคู่):

| Key | Value | Target |
| :--- | :--- | :--- |
| `LINE_MESSAGING_ACCESS_TOKEN` | Channel access token (long-lived) จากขั้นที่ 2 | Production, Preview |
| `ALERT_WEBHOOK_SECRET` | รหัสลับแบบสุ่มความยาวอย่างน้อย 24 ตัวอักษร | Production, Preview |

*(หมายเหตุ: ตัวแปร `VITE_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `VITE_LINE_LIFF_ID`, `LINE_CHANNEL_ID` มีอยู่แล้วจากการตั้งค่า Social Login)*

หลังจากเพิ่มตัวแปรแล้ว ให้กด **Redeploy** 1 รอบ

---

## ขั้นที่ 4: ตั้งค่า Real-time Webhook บน Supabase (แจ้งภายใน 1–2 วินาที)
1. เข้า **Supabase Dashboard → Database → Webhooks** *(หรือ Integrations → Database Webhooks)*
2. กด **Enable Webhooks** (ถ้ายังไม่เคยเปิด) แล้วกด **Create a new hook**
3. กรอกค่าตามนี้:
   - **Name:** `line-water-quality-alert`
   - **Table:** `public.measurement_data`
   - **Events:** ติ๊กเฉพาะ **`Insert`**
   - **Type:** `HTTP Request`
   - **Method:** `POST`
   - **URL:** `https://wastewater-quality-monitoring.vercel.app/api/line-alert-webhook`
   - **Timeout:** `5000` ms
   - **HTTP Headers:** กด **Add header**
     - `Content-Type`: `application/json`
     - `x-webhook-secret`: *(ใส่ค่าเดียวกับ `ALERT_WEBHOOK_SECRET` บน Vercel เป๊ะ ๆ)*
4. กด **Create webhook**

> Supabase Database Webhook ทำงานแบบ Asynchronous หลัง `INSERT` สำเร็จแล้ว จึงไม่ทำให้เซ็นเซอร์ส่งข้อมูลช้าลงหรือเกิดข้อผิดพลาดแม้ระบบแจ้งเตือนจะมีปัญหา

---

## ขั้นที่ 5: เพิ่มปุ่มตั้งค่าแจ้งเตือนใน LINE Rich Menu (แนะนำ)
สามารถเพิ่มลิงก์นี้ใน **LINE OA Manager → Rich Menu** เพื่อให้ผู้ใช้กดปรับช่วงค่า pH/DO ได้จากในแอป LINE โดยตรง:

- **ตั้งค่าแจ้งเตือน LINE:** `https://liff.line.me/2013114340-u9dLp7Zr?view=alerts`

*(นอกจากนี้ ทุกการ์ดแจ้งเตือนที่เด้งเข้าแชท LINE จะมีปุ่ม **"ปรับช่วงแจ้งเตือน"** ลิงก์มาที่หน้านี้ให้อัตโนมัติอยู่แล้ว)*

---

## ข้อควรทราบสำหรับผู้ใช้งาน
1. ผู้ใช้ทุกคนที่ต้องการรับแจ้งเตือนต้อง **เพิ่มเพื่อน (Add Friend)** LINE OA **`Wastewater Quality`** และไม่บล็อกแชท OA
2. **ระบบจะปิดรับแจ้งเตือนไว้เป็นค่าเริ่มต้น (Opt-in)** เพื่อไม่ให้ส่งข้อความไปรบกวนทุกคน — ผู้ใช้ที่ต้องการรับแจ้งเตือนต้องกดไอคอนระฆัง (🔔) หรือเปิดลิงก์ `?view=alerts` แล้วเปิดสวิตช์ **"เปิดรับแจ้งเตือนเข้าแชทส่วนตัว LINE"** และกดบันทึกเองก่อน (ค่าเกณฑ์เริ่มต้นคือ `pH 6.0–8.5`, `DO ≥ 5.0`, `Offline 30 นาที`, ส่ง 1 ครั้งต่อเหตุการณ์)
3. ถ้าล็อกอินด้วย **Email / Google** สามารถกดไอคอนระฆัง (🔔) บนแถบเมนูด้านบน แล้วกดปุ่ม **"เชื่อมบัญชี LINE"** เพื่อรับแจ้งเตือนเข้าแชทส่วนตัวได้เช่นกัน
4. กดปุ่ม **"ส่งข้อความทดสอบเข้า LINE"** ในหน้าตั้งค่าเพื่อยืนยันว่าระบบส่งเข้าแชทส่วนตัวได้จริง
