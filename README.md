# HydroMonitor — Wastewater Quality Monitoring System

ระบบติดตามคุณภาพน้ำเสียแบบเรียลไทม์สำหรับ **ต้นแบบระบบบำบัดน้ำเสีย โรงพยาบาลพระนั่งเกล้า**  
พัฒนาด้วย **React 18 + Vite 6 + Chart.js 4 + Three.js + Supabase** (Auth, 2FA/MFA, Realtime, Row-Level Security) และ Deploy บน **Vercel**

**Live Production:** https://wastewater-quality-monitoring.vercel.app

---

## ฟีเจอร์หลัก (Key Features)

### 1. Real-time Dashboard & 3D Pond View
- แสดงค่า **pH** และ **Dissolved Oxygen (DO)** ในรูปแบบเกจครึ่งวงกลม แยกชัดเจนระหว่าง **ก่อนบำบัด (Influent)** และ **หลังบำบัด (Effluent)**
- แสดงพารามิเตอร์เสริมจากการตรวจวัดแล็บ (`SS`, `Nitrite`, `Nitrate`, `Phosphate`, `Water Level In/Out`)
- รองรับ **มุมมองบ่อบำบัด 3 มิติ (3D Pond View)** ด้วย Three.js แสดงสถานะและค่า pH/DO แบบเรียลไทม์ของแต่ละบ่อ (สลับได้จากปุ่ม `3D` บนแถบด้านบน)
- รับข้อมูลใหม่แบบ **Realtime** ผ่าน Supabase Subscriptions พร้อมระบบรีเฟรชอัตโนมัติและปุ่มกดรีเฟรชด้วยตนเอง
- แสดงเวลาอัปเดตล่าสุด (Last Updated) และแบนเนอร์แจ้งเตือนเมื่อสถานีเซ็นเซอร์ออฟไลน์หรือส่งข้อมูลล่าช้าเกิน 30 นาที
- คัดกรองสถานีทดสอบ (ชื่อหรือรหัสที่มีคำว่า `test` / `ทดสอบ`) ออกจากหน้า Dashboard อัตโนมัติ

### 2. History Analysis & CSV Export (Read-only)
- แสดงกราฟแนวโน้มย้อนหลังแบบอินเทอร์แอกทีฟ (`PondTrendChart` — เลือกดูบ่อก่อนบำบัด / บ่อหลังบำบัด / เปรียบเทียบ) ทั้งโหมด **รายวัน (Daily)** และ **รายเดือน (Monthly)**
- แสดงตารางแบ่ง 2 ฝั่ง (`ก่อนบำบัด` | `หลังบำบัด`) แบบ **อ่านอย่างเดียว** โดย **รวมแถวเซ็นเซอร์ + ผลแล็บที่จับคู่เวลาเดียวกันเป็น 1 แถว (`เซ็นเซอร์+แล็บ`)** อัตโนมัติ
- กรองข้อมูลตามช่วงวันที่ (Start/End Date) แบบแยก query ไม่กระทบค่าเรียลไทม์บน Dashboard พร้อมตัวกรองแหล่งข้อมูล (`ทั้งหมด`, `เซ็นเซอร์`, `กรอกมือ`) และตัวเลือกรวม/ซ่อนสถานีทดสอบ
- แบ่งหน้าตาราง (Pagination) และส่งออกข้อมูลเป็นไฟล์ **CSV** ตามโหมด (รายวัน/รายเดือน) และตัวกรองที่เลือกอยู่

### 3. Manual Lab Data Entry (Sensor Timestamp Matching)
- **ฟอร์มด้านบน:** จับคู่กับ **รอบเวลาเซ็นเซอร์ล่าสุด** ของชุดที่เลือก (`ก่อนบำบัด` / `หลังบำบัด`) ให้อัตโนมัติ พร้อมแสดงค่า `pH`/`DO` อ้างอิงจากเซ็นเซอร์และปิดติ๊ก `pH`/`DO` เป็นค่าเริ่มต้น (ติ๊กเปิดกรอกทับได้เมื่อต้องการ)
- **ตารางบันทึกผลแล็บตามรอบเวลาด้านล่าง:** แสดงตาราง 2 ฝั่ง (`ก่อนบำบัด` | `หลังบำบัด`) พร้อมตัวกรองช่วงวันที่/แหล่งข้อมูล กดปุ่ม **`+`** บนแถวเซ็นเซอร์ใดก็ได้เพื่อเปิด Modal กรอกผลแล็บให้ตรงช่วงเวลานั้นทันที (ไม่ต้องเลือกเวลาใหม่) หรือกด **แก้ไข / ลบ** เฉพาะส่วนข้อมูลแล็บได้โดยไม่กระทบค่าเซ็นเซอร์เดิม

### 4. Authentication, Two-Factor Authentication (2FA) & 4-Tier RBAC
- เชื่อมต่อ **Supabase Authentication** จริง: เข้าสู่ระบบ, สมัครสมาชิก (ส่งคำขอรออนุมัติ), ลืมรหัสผ่าน และตั้งรหัสผ่านใหม่
- **ยืนยันตัวตน 2 ชั้น (2FA / TOTP):** ใช้ระบบ MFA ในตัวของ Supabase Auth รองรับ Google Authenticator, Microsoft Authenticator, Authy และ Apple Passwords
  - ผู้ใช้ทุกคนสามารถเปิด/ปิด 2FA เองได้จากเมนูโปรไฟล์มุมขวาบน (`ความปลอดภัย (2FA)`) พร้อม QR Code + Setup Key และยืนยันรหัส OTP 6 หลักทั้งตอนเปิด, ตอนล็อกอิน และตอนปิด
  - แสดงแถบแนะนำให้เปิดใช้งาน 2FA สำหรับบัญชีระดับ `admin` และ `superadmin` ที่ยังไม่ได้เปิดใช้งาน
- ควบคุมสิทธิ์ทั้งฝั่งหน้าเว็บและฐานข้อมูลด้วย **PostgreSQL Row-Level Security (RLS)** แบ่งเป็น 4 ระดับ:

| สิทธิ์ (Role) | ดู Dashboard & ประวัติ | กรอก/แก้/ลบข้อมูลแล็บ | จัดการสถานีเซ็นเซอร์ | จัดการผู้ใช้ & อนุมัติคำขอ | ดูบันทึกระบบ (Logs) |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Super Admin** (`superadmin`) | ✅ | ✅ | ✅ เพิ่ม / แก้ไขทุกฟิลด์ / ลบ | ✅ ทุกระดับ (รวม `superadmin`) | ✅ |
| **Admin** (`admin`) | ✅ | ✅ | ✅ เพิ่ม / แก้ไขทุกฟิลด์ / ลบ | ✅ ถึงระดับ `admin` และทุกโรงพยาบาล (ยกเว้นแก้/ลบ `superadmin`) | ✅ |
| **User** (`user`) | ✅ | ✅ | ❌ | ❌ | ❌ |
| **Viewer** (`viewer`) | ✅ | ❌ | ❌ | ❌ | ❌ |

### 5. Station / Device Management & System Audit Logs
- ตรวจสอบสถานะการเชื่อมต่อของสถานีเซ็นเซอร์ (`ออนไลน์` / `ล่าช้า` / `ออฟไลน์`), ประเภทสถานี (`pre` / `post`), รหัสอุปกรณ์, เฟิร์มแวร์ และเวลาติดต่อล่าสุด
- `Admin` และ `Super Admin` สามารถเพิ่มสถานี แก้ไขข้อมูลสถานีได้ครบทุกฟิลด์ และลบสถานีได้ (ไม่เข้าถึงหรือเปิดเผยข้อมูลลับในตาราง `station_credential`)
- บันทึกเหตุการณ์สำคัญทั้งหมดลง `system_logs` (Login/Logout, 2FA Enable/Disable, Manual Entry, Device/User Management) พร้อมตัวกรองแยกประเภท

### 6. UI/UX & Performance
- แถบนำทางด้านบนแบบ Top Navigation Bar (`TopNav`) พร้อมเมนูโปรไฟล์และเมนูมือถือ
- รองรับ **2 ภาษา (ไทย / อังกฤษ)** และ **2 ธีม (Dark Mode / Light Mode)**
- Responsive Design รองรับ Desktop, Tablet และ Mobile
- ปรับจูนความเร็วด้วย `React.lazy` Code Splitting, Vite `manualChunks`, Chart.js Tree-shaking และ Memoization

---

## Tech Stack

- **Frontend:** React 18, Vite 6, Lucide React
- **Charts & 3D:** Chart.js 4, react-chartjs-2, Three.js
- **Backend / Database:** Supabase (`@supabase/supabase-js` v2 — PostgreSQL, Auth, MFA/2FA, Realtime, RLS)
- **Hosting / CI-CD:** Vercel (Auto-deploy จาก GitHub branch `main`)

---

## โครงสร้างฐานข้อมูล (Supabase Architecture)

ระบบออกแบบให้เชื่อมต่อกับ **ตารางฮาร์ดแวร์เดิมโดยไม่แก้ไขโครงสร้างตาราง** และแยกตารางสำหรับเว็บไว้ต่างหาก:

- **ตารางระบบเซ็นเซอร์เดิม (ไม่แก้ schema):**
  - `public.hospital` — ข้อมูลโรงพยาบาล
  - `public.station` — ข้อมูลสถานีเซ็นเซอร์ (`station_name`, `device_type`, `device_code`, `firmware_version`, `last_seen`)
  - `public.measurement_data` — ค่าตรวจวัดอัตโนมัติจากเซ็นเซอร์ (`ph_value`, `do_value`, `measured_at`) — *อ่านอย่างเดียว*
  - `public.station_credential` — *ไม่เข้าถึงและไม่เปิดสิทธิ์จากหน้าเว็บ*
- **ตารางเสริมสำหรับเว็บแอป (3 ตารางใหม่):**
  - `public.manual_measurements` — ค่าตรวจวัดแล็บที่กรอกด้วยตนเอง
  - `public.user_profiles` — ข้อมูลโปรไฟล์ สิทธิ์การใช้งาน และสถานะการอนุมัติ (เชื่อมกับ `auth.users` ผ่าน Trigger)
  - `public.system_logs` — บันทึกประวัติการใช้งานระบบ

### ลำดับการรันสคริปต์ SQL บน Supabase (สำหรับตั้งค่าระบบใหม่)
รันใน **Supabase Dashboard → SQL Editor** ตามลำดับนี้:
1. `supabase_additional_tables.sql` — สร้าง 3 ตารางเสริม (`manual_measurements`, `user_profiles`, `system_logs`)
2. `supabase_auth_setup.sql` — ตั้งค่า Trigger ผูก `auth.users` → `user_profiles`, สิทธิ์อ่านตารางเซ็นเซอร์ และ RLS พื้นฐาน
3. `supabase_superadmin_setup.sql` — เปิดสิทธิ์ 4 ระดับ (`superadmin` > `admin` > `user` > `viewer`)
4. `supabase_admin_full_edit_setup.sql` — เปิดสิทธิ์ให้ `admin` และ `superadmin` จัดการสถานีเซ็นเซอร์และผู้ใช้ได้อย่างสมบูรณ์
5. `supabase_manual_sensor_link.sql` *(แนะนำ)* — เพิ่มคอลัมน์ `sensor_record_id` และ partial unique index บน `manual_measurements` สำหรับล็อก 1 รอบเซ็นเซอร์ = 1 ชุดผลแล็บระดับฐานข้อมูล

> **หมายเหตุ:**
> - ระบบ **2FA (TOTP)** ใช้ Supabase Auth MFA ในตัว ไม่ต้องรัน SQL เพิ่ม
> - ไฟล์ `supabase_setup.sql` และ `hardware/esp32_supabase_sample.ino` เป็นตัวอย่างเวอร์ชันเก่าสำหรับอ้างอิงเท่านั้น

---

## วิธีติดตั้งและรันในเครื่อง (Local Development)

### 1. Clone โปรเจกต์และติดตั้ง Dependencies
```bash
git clone https://github.com/kittikhun002/Wastewater-Quality-Monitoring.git
cd Wastewater-Quality-Monitoring
npm install
```

### 2. ตั้งค่า Environment Variables
คัดลอกไฟล์ `.env.example` เป็น `.env` แล้วใส่ค่าของโปรเจกต์ Supabase:
```bash
cp .env.example .env
```

```env
VITE_APP_TITLE=HydroMonitor - ระบบติดตามคุณภาพน้ำเสีย
VITE_APP_VERSION=1.2.0
VITE_HOSPITAL_NAME=โรงพยาบาลพระนั่งเกล้า
VITE_DEFAULT_LANG=th

VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
VITE_ENABLE_MOCK=false
VITE_REFRESH_INTERVAL=5000
```

> ระบบรองรับทั้ง `VITE_SUPABASE_PUBLISHABLE_KEY` และ `VITE_SUPABASE_ANON_KEY`  
> หากต้องการรันแบบจำลองข้อมูลออฟไลน์ (ไม่ต้องต่อ Supabase) ให้ตั้ง `VITE_ENABLE_MOCK=true`

### 3. รัน Development Server
```bash
npm run dev
```
เปิดเบราว์เซอร์ที่ `http://localhost:5173/`

### 4. Build สำหรับ Production
```bash
npm run build
npm run preview
```

---

## โหมดจำลองข้อมูล (Mock Mode)

เมื่อตั้ง `VITE_ENABLE_MOCK=true` เท่านั้น สามารถใช้บัญชีทดสอบในเครื่องได้ดังนี้:
- **Super Admin:** `admin@hydro.com` (หรือ `admin`) / รหัสผ่าน `admin`
- **User:** `somsri@hydro.com` / รหัสผ่าน `user123`

*(เมื่อตั้ง `VITE_ENABLE_MOCK=false` ระบบจะใช้บัญชีจริงจาก Supabase Authentication เท่านั้น)*

---

## การ Deploy บน Vercel

1. เชื่อมต่อ repository นี้กับโปรเจกต์บน Vercel โดยตั้งค่า:
   - **Framework Preset:** `Vite`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
2. เพิ่ม Environment Variables ใน **Vercel Project Settings → Environment Variables**:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_PUBLISHABLE_KEY`
   - `VITE_ENABLE_MOCK=false`
   - *(เลือกใส่เพิ่มเติมได้)* `VITE_APP_TITLE`, `VITE_HOSPITAL_NAME`, `VITE_DEFAULT_LANG`
3. เพิ่มโดเมน Vercel ลงใน **Supabase Dashboard → Authentication → URL Configuration**:
   - **Site URL:** `https://<your-vercel-domain>.vercel.app`
   - **Redirect URLs:** `https://<your-vercel-domain>.vercel.app/**`

---

## โครงสร้างโปรเจกต์ (Project Structure)

```text
Wastewater-Quality-Monitoring/
├── index.html                           # HTML Entry Point
├── package.json                         # Dependencies และ npm scripts
├── vite.config.js                       # Vite build & manualChunks config
├── .env.example                         # แม่แบบตัวแปรแวดล้อม (Environment Variables)
├── supabase_additional_tables.sql       # SQL สร้าง 3 ตารางใหม่สำหรับเว็บ
├── supabase_auth_setup.sql              # SQL Auth Trigger และ RLS พื้นฐาน
├── supabase_superadmin_setup.sql        # SQL อัปเกรดสิทธิ์ 4 ระดับ (SuperAdmin)
├── supabase_admin_full_edit_setup.sql   # SQL เปิดสิทธิ์แก้ไขสถานีและผู้ใช้สำหรับ Admin
├── supabase_station_edit_setup.sql      # SQL สิทธิ์จัดการตาราง station แยกเฉพาะ
├── supabase_manual_sensor_link.sql      # SQL เชื่อม manual_measurements กับ sensor_record_id
├── src/
│   ├── main.jsx                         # React DOM Entry
│   ├── App.jsx                          # Main Layout, Routing (React.lazy) & TwoFactorModal
│   ├── config.js                        # โหลดและตรวจสอบค่า Environment Variables
│   ├── index.css                        # Design System (Dark/Light Theme + Responsive)
│   ├── context/
│   │   └── AppContext.jsx               # Global State (Auth, 2FA/MFA, Live Telemetry, CRUD, Logs)
│   ├── services/
│   │   └── supabaseClient.js            # Supabase Queries, Realtime, Auth & MFA Helpers
│   ├── three/
│   │   └── pondScene.js                 # Three.js 3D Wastewater Pond Scene
│   ├── utils/
│   │   ├── calculations.js              # Snapshot, Sensor-Lab Merging, Aggregation & CSV Export
│   │   └── chartSetup.js                # Chart.js Tree-shaken Registration
│   ├── i18n/
│   │   └── translations.js              # ข้อความ 2 ภาษา (TH / EN)
│   ├── components/
│   │   ├── DeviceModal.jsx              # Modal เพิ่ม/แก้ไขสถานีเซ็นเซอร์
│   │   ├── ErrorBoundary.jsx            # ดักจับ Runtime Error ของหน้าเว็บ
│   │   ├── GaugeChart.jsx               # เกจครึ่งวงกลม (pH, DO)
│   │   ├── HistoryDataTables.jsx        # ตาราง 2 ฝั่ง (อ่านอย่างเดียวใน History / กรอกได้ใน Manual)
│   │   ├── LanguageToggle.jsx           # ปุ่มสลับภาษา TH / EN
│   │   ├── ManualEditModal.jsx          # Modal บันทึก/แก้ไขผลแล็บจับคู่รอบเวลาเซ็นเซอร์
│   │   ├── PondTrendChart.jsx           # กราฟแนวโน้มก่อน/หลังบำบัดและโหมดเปรียบเทียบ
│   │   ├── ThemeToggle.jsx              # ปุ่มสลับโหมดมืด/สว่าง
│   │   ├── TopControls.jsx              # แถบควบคุมมุมขวาบน (3D, ธีม, ภาษา)
│   │   ├── TopNav.jsx                   # แถบเมนูนำทางด้านบนและเมนูโปรไฟล์ (2FA, Logout)
│   │   ├── TwoFactorModal.jsx           # Modal ตั้งค่าเปิด/ปิด 2FA (QR Code + OTP)
│   │   ├── UserModal.jsx                # Modal เพิ่ม/แก้ไขข้อมูลและสิทธิ์ผู้ใช้
│   │   └── View3DToggle.jsx             # ปุ่มสลับเข้ามุมมองบ่อบำบัด 3D
│   └── views/
│       ├── LoginView.jsx                # เข้าสู่ระบบ / 2FA OTP / สมัครสมาชิก / รีเซ็ตรหัสผ่าน
│       ├── DashboardView.jsx            # แดชบอร์ดเรียลไทม์ (ก่อน/หลังบำบัด) + แถบแนะนำ 2FA
│       ├── Pond3DView.jsx               # หน้าแสดงผลบ่อบำบัดน้ำเสียแบบ 3 มิติ
│       ├── HistoryView.jsx              # กราฟประวัติ, ตัวกรอง, ตารางอ่านอย่างเดียว, Export CSV
│       ├── ManualEntryView.jsx          # บันทึกผลแล็บรอบล่าสุด + ตาราง 2 ฝั่งกรอกตามเวลา
│       ├── DevicesView.jsx              # จัดการสถานีเซ็นเซอร์ (Admin / SuperAdmin)
│       ├── UsersView.jsx                # จัดการผู้ใช้และอนุมัติคำขอ (Admin / SuperAdmin)
│       └── LogsView.jsx                 # ประวัติการใช้งานระบบ (Admin / SuperAdmin)
├── hardware/
│   └── esp32_supabase_sample.ino        # ตัวอย่างโค้ด ESP32 (อ้างอิง)
└── vanilla_backup/                      # สำเนาโค้ด HTML/CSS/JS เวอร์ชันเดิม
```
