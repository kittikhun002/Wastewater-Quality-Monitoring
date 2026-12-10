# คู่มือตั้งค่าเข้าสู่ระบบด้วย Google (Gmail) และ LINE (LIFF + Rich Menu)

ไฟล์นี้อธิบายขั้นตอนตั้งค่าฝั่ง **Google Cloud**, **Supabase**, **LINE Developers** และ **Vercel** สำหรับระบบ HydroMonitor (`https://wastewater-quality-monitoring.vercel.app`)

---

## ขั้นที่ 0: รัน SQL เพิ่มคอลัมน์ Social Login บน Supabase (ทำครั้งเดียว)

1. เปิด **Supabase Dashboard → SQL Editor**
2. คัดลอกเนื้อหาในไฟล์ `supabase_social_auth_setup.sql` แล้วกด **Run**
   - ไฟล์นี้แก้ไขเฉพาะตาราง `public.user_profiles` ของหน้าเว็บและฟังก์ชัน Trigger `handle_new_auth_user()` เท่านั้น
   - **ไม่แก้ไข 4 ตารางเดิมของระบบเซ็นเซอร์** (`hospital`, `station`, `measurement_data`, `station_credential`)

---

## ส่วนที่ 1: เปิดใช้งานเข้าสู่ระบบด้วย Google (Gmail)

### 1.1 สร้าง OAuth Client ID ใน Google Cloud Console
1. ไปที่ https://console.cloud.google.com/apis/credentials
2. เลือกโปรเจกต์ (หรือสร้างใหม่) → ไปที่ **OAuth consent screen** ตั้งเป็น **External** แล้วกรอกชื่อแอป (`HydroMonitor`) และอีเมลผู้ติดต่อให้เรียบร้อย
3. กลับไปที่ **Credentials → Create Credentials → OAuth client ID**:
   - **Application type:** `Web application`
   - **Name:** `HydroMonitor Web`
   - **Authorized JavaScript origins:**
     - `https://wastewater-quality-monitoring.vercel.app`
     - `http://localhost:5173` *(เผื่อทดสอบในเครื่อง)*
   - **Authorized redirect URIs:**
     - `https://<รหัสโปรเจกต์-supabase>.supabase.co/auth/v1/callback`
     *(คัดลอก URL นี้ได้ตรงจากหน้า Supabase Dashboard → Authentication → Providers → Google)*
4. กด **Create** แล้วคัดลอก **Client ID** และ **Client Secret** เก็บไว้

### 1.2 เปิด Google Provider ใน Supabase Dashboard
1. เปิด **Supabase Dashboard → Authentication → Providers → Google**
2. เปิดสวิตช์ **Enable Sign in with Google**
3. วาง **Client ID** และ **Client Secret** → กด **Save**
4. ตรวจสอบหน้า **Authentication → URL Configuration**:
   - **Site URL:** `https://wastewater-quality-monitoring.vercel.app`
   - **Redirect URLs:** `https://wastewater-quality-monitoring.vercel.app/**` (และ `http://localhost:5173/**` หากต้องการเทสต์ในเครื่อง)

> เสร็จทันที! เมื่อผู้ใช้กด **"เข้าสู่ระบบด้วย Google"** บนเว็บ:
> - ถ้าเป็น Gmail ที่มีอยู่แล้วและได้รับอนุมัติ → เข้าใช้งานตามสิทธิ์เดิมทันที
> - ถ้าเป็น Gmail ใหม่ → ระบบจะสร้างคำขอ `pending` ไปรอ Admin อนุมัติในหน้า **จัดการผู้ใช้**

---

## ส่วนที่ 2: เปิดใช้งานเข้าสู่ระบบด้วย LINE และ LINE OA Rich Menu (LIFF)

### 2.1 สร้าง LINE Login Channel และ LIFF App
1. เข้า https://developers.line.biz/console/ → เลือก Provider ของโรงพยาบาล/ทีม (หรือสร้างใหม่)
2. กด **Create a new channel → LINE Login**:
   - กรอกชื่อ Channel (เช่น `HydroMonitor Login`) และเลือก App types: **Web app**
   - หลังสร้างเสร็จให้คัดลอก **Channel ID** (เป็นตัวเลข เช่น `2001234567`) เก็บไว้สำหรับตัวแปร `LINE_CHANNEL_ID`
   - แนะนำให้กดเปลี่ยนสถานะ Channel จาก **Developing** เป็น **Published** เมื่อพร้อมให้ผู้ใช้ทั่วไปใช้งาน (ถ้ายังอยู่ Developing จะล็อกอินได้เฉพาะบัญชีผู้พัฒนา/Tester ที่เพิ่มไว้)
3. ใน Channel เดียวกัน ไปที่แท็บ **LIFF → Add**:
   - **LIFF app name:** `HydroMonitor`
   - **Size:** `Full`
   - **Endpoint URL:** `https://wastewater-quality-monitoring.vercel.app`
   - **Scopes:** ติ๊กเลือก **`profile`** และ **`openid`** *(สำคัญมาก ต้องติ๊ก `openid` เพื่อรับ ID Token)*
   - **Bot link feature:** เลือก `On (Normal)` หากต้องการผูกกับ LINE OA ของโรงพยาบาล
4. กด **Add** แล้วคัดลอก **LIFF ID** (เช่น `2001234567-AbCdEfGh`) เก็บไว้สำหรับตัวแปร `VITE_LINE_LIFF_ID`

### 2.2 ตั้งค่า Environment Variables บน Vercel
ไปที่ **Vercel Dashboard → โปรเจกต์ `wastewater-quality-monitoring` → Settings → Environment Variables** แล้วเพิ่ม 3 ตัวแปรนี้ (เลือก `Production`, `Preview`, `Development`):

| ตัวแปร | ประเภท | ค่าที่ใส่ |
| :--- | :---: | :--- |
| `VITE_LINE_LIFF_ID` | Config (Public) | LIFF ID จากข้อ 2.1 (เช่น `2001234567-AbCdEfGh`) |
| `LINE_CHANNEL_ID` | **Secret** | Channel ID (ตัวเลข) ของ LINE Login Channel |
| `SUPABASE_SERVICE_ROLE_KEY` | **Secret** | Service Role Key (หรือ `sb_secret_...`) จาก **Supabase Dashboard → Project Settings → API** *(เก็บฝั่ง Server เท่านั้น ห้ามใส่ `VITE_`)* |

หลังเพิ่มครบแล้วให้กด **Redeploy** 1 ครั้งเพื่อให้ค่า `VITE_LINE_LIFF_ID` ถูกฝังเข้าไปในเว็บ

### 2.3 ผูกปุ่ม LINE OA Rich Menu (Deep Link)
เข้า **LINE Official Account Manager** (https://manager.line.biz/) → เมนู **Rich menus** → สร้าง Rich Menu แล้วตั้ง Action ของแต่ละปุ่มเป็นประเภท **Link (URI)** ดังนี้ (แทน `<LIFF_ID>` ด้วย LIFF ID ของคุณ):

| ปุ่มบน Rich Menu | ลิงก์ (URI Action) | ผลลัพธ์หลังยืนยันตัวตนผ่าน |
| :--- | :--- | :--- |
| **บันทึกข้อมูลน้ำเสีย** | `https://liff.line.me/<LIFF_ID>?view=manual` | เปิดหน้า **บันทึกข้อมูล** ทันที *(ถ้าเป็นสิทธิ์ `viewer` จะพาไปหน้าแดชบอร์ดแทน)* |
| **ดูแดชบอร์ด** | `https://liff.line.me/<LIFF_ID>?view=dashboard` | เปิดหน้า **แดชบอร์ดเรียลไทม์** |
| **ประวัติย้อนหลัง** | `https://liff.line.me/<LIFF_ID>?view=history` | เปิดหน้า **ประวัติและกราฟ** |
| **มุมมองบ่อ 3 มิติ** | `https://liff.line.me/<LIFF_ID>?view=pond3d` | เปิดหน้า **3D Pond View** |

---

## ขั้นตอนทดสอบ Flow ของ LINE (ตั้งแต่ต้นจนจบ)
1. ผู้ใช้กดปุ่มใน **LINE Rich Menu** (หรือกดปุ่ม **"เข้าสู่ระบบด้วย LINE"** บนหน้าเว็บ)
2. ระบบตรวจ `LINE ID Token` ผ่าน `/api/line-auth` อัตโนมัติ → เข้าครั้งแรกจะสร้างคำขอ `pending` และโชว์หน้าจอรออนุมัติพร้อมชื่อ/รูป LINE (ยังไม่สามารถเข้าดูหรือแก้ไขข้อมูลใดๆ ได้)
3. **Admin** เข้าเว็บไปที่ **จัดการผู้ใช้ → รับการแจ้งเตือน (คำขอสมัครใช้งาน)** → เห็นรายการติดป้ายสีเขียว **`LINE`** → เลือกสิทธิ์ (`ผู้ใช้` / `ผู้ชม` / `แอดมิน`) → กด **อนุมัติ**
4. ผู้ใช้กดปุ่ม **"ตรวจสอบสถานะอีกครั้ง"** (หรือกด Rich Menu ใหม่อีกครั้ง) → เข้าหน้า **บันทึกข้อมูล** / **แดชบอร์ด** ได้ทันทีโดยไม่ต้องจำรหัสผ่าน!
