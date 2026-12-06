# HydroMonitor - Wastewater Quality Monitoring System (React + Vite)
ระบบติดตามคุณภาพน้ำเสีย ต้นแบบระบบบำบัด โรงพยาบาลพระนั่งเกล้า

โครงสร้างโปรเจกต์ได้รับการปรับเปลี่ยนจาก Vanilla HTML/JS/CSS มาเป็น **React 18 + Vite** แบบ Single Page Application (SPA) พร้อม Component-based Architecture และ State Management ผ่าน Context API

---

## 🚀 วิธีการติดตั้งและรันโปรเจกต์

### 1. เข้าสู่โฟลเดอร์โปรเจกต์
```bash
cd Wastewater-Quality-Monitoring
```

### 2. ติดตั้ง Dependencies
```bash
npm install
```

### 3. เริ่มต้น Development Server
```bash
npm run dev
```
เข้าใช้งานผ่านเบราว์เซอร์ได้ที่: **`http://localhost:5173/`**

### 4. Build สำหรับ Production
```bash
npm run build
```

---

## 🔑 บัญชีผู้ใช้สำหรับการทดสอบ (Quick Demo)
- **ผู้ดูแลระบบ (Admin):**
  - อีเมล: `admin@hydro.com` หรือ `admin`
  - รหัสผ่าน: `admin`
  *(สามารถเข้าถึงเมนู Device Manager, User Management และ System Logs ได้)*
- **เจ้าหน้าที่ทั่วไป (User):**
  - อีเมล: `somsri@hydro.com`
  - รหัสผ่าน: `user123`

---

## 📁 โครงสร้างโปรเจกต์ใหม่ (React Project Structure)

```
Wastewater-Quality-Monitoring/
├── index.html                 # HTML Entry Point
├── package.json               # Dependencies และ Scripts
├── vite.config.js             # Vite Configuration
├── src/
│   ├── main.jsx               # React DOM Entry
│   ├── App.jsx                # Main Layout & Routing
│   ├── index.css              # Glassmorphism Design System & Utility Classes
│   ├── context/
│   │   └── AppContext.jsx     # Global State (Auth, Language, Data, Devices, Users, Logs)
│   ├── i18n/
│   │   └── translations.js    # พจนานุกรมแปลภาษา ไทย (TH) และ อังกฤษ (EN)
│   ├── utils/
│   │   └── calculations.js    # คำนวณค่าทางสถิติ, วันที่, และ Export CSV
│   ├── components/
│   │   ├── GaugeChart.jsx     # กราฟเกจครึ่งวงกลม (pH, DO) ด้วย Chart.js
│   │   ├── Sidebar.jsx        # แถบเมนูด้านข้างพร้อม Badge แจ้งเตือน
│   │   ├── MobileHeader.jsx   # แถบ Header สำหรับหน้าจอมือถือ
│   │   ├── LanguageToggle.jsx # ปุ่มสลับภาษา TH / EN
│   │   ├── DeviceModal.jsx    # Modal เพิ่ม/แก้ไขอุปกรณ์
│   │   └── UserModal.jsx      # Modal เพิ่ม/แก้ไขผู้ใช้งาน
│   └── views/
│       ├── LoginView.jsx      # หน้าต่างเข้าสู่ระบบ (พร้อมปุ่ม Demo)
│       ├── DashboardView.jsx  # แดชบอร์ดสรุปผลแบบเรียลไทม์ (ก่อน/หลังบำบัด)
│       ├── HistoryView.jsx    # กราฟแนวโน้มประวัติและตารางข้อมูล (Daily / Monthly / Export CSV)
│       ├── ManualEntryView.jsx# แบบฟอร์มบันทึกค่าผลตรวจจริง
│       ├── DevicesView.jsx    # จัดการอุปกรณ์ (Admin)
│       ├── UsersView.jsx      # จัดการผู้ใช้งานและคำขอสมัครสมาชิก (Admin)
│       └── LogsView.jsx       # บันทึกประวัติการทำงานของระบบ (Admin)
└── vanilla_backup/            # สำเนาไฟล์ HTML/JS/CSS เดิม
```

---

## 🌟 ฟังก์ชันหลักในเวอร์ชัน React
1. **Multi-language (i18n):** รองรับภาษาไทย (TH) และภาษาอังกฤษ (EN) ทั้งระบบ สามารถกดสลับได้ทันทีจากมุมบนขวา
2. **Interactive Gauges & Charts:** กราฟเกจ pH, DO และกราฟเส้นประวัติวิเคราะห์แบบแยกก่อนบำบัด-หลังบำบัด
3. **Data Logging & Export:** บันทึกข้อมูลแบบระบุพารามิเตอร์ และดาวน์โหลดเป็นไฟล์ CSV ได้ทันที
4. **Role-Based Access Control:** ควบคุมสิทธิ์การเข้าถึงเมนูของผู้ดูแลระบบ (Admin) และผู้ใช้ทั่วไป
5. **Pending Approval Workflow:** ระบบแจ้งเตือนและอนุมัติคำขอสมัครใช้งานใหม่
6. **Glassmorphism UI:** ดีไซน์สไตล์ Futuristic Dark Mode รองรับการแสดงผลทุกขนาดหน้าจอ (Desktop, Tablet, Mobile)