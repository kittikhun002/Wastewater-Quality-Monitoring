# รายละเอียดความต้องการของระบบ (Project Requirements)
## โครงการ: HydroMonitor - ระบบติดตามคุณภาพน้ำเสีย (Wastewater Quality Monitoring System)

เอกสารนี้รวบรวมสิ่งที่โปรเจกต์นี้ต้องการทั้งหมด ทั้งในแง่ของระบบประมวลผล (Software/Runtime), ไลบรารีที่จำเป็น (Dependencies), ตัวแปรสภาพแวดล้อม (Environment Variables), เซ็นเซอร์และฮาร์ดแวร์ (IoT / Hardware), และข้อกำหนดในการนำไปใช้งานจริง

---

## 1. ข้อกำหนดสภาพแวดล้อมในการพัฒนา (System & Runtime Requirements)

| รายการ | เวอร์ชันที่แนะนำ | รายละเอียด |
| :--- | :--- | :--- |
| **Node.js** | `>= 18.0.0` (แนะนำ LTS v20.x) | ตัวรันจาวาสคริปต์สำหรับรัน Vite dev server และ build |
| **npm** | `>= 9.0.0` หรือ `10.x` | ตัวจัดการแพ็กเกจ (มาพร้อมกับ Node.js) |
| **Web Browser** | Chrome, Edge, Safari, Firefox ล่าสุด | รองรับ ES Modules, CSS Grid, Glassmorphism Backdrop-Filter |
| **OS** | Windows 10/11, macOS หรือ Linux | ใช้งานได้ทุกแพลตฟอร์ม |

---

## 2. ไลบรารีและเทคโนโลยีที่โปรเจกต์ใช้ (Dependencies)

### Core Framework & Bundler
- **React 18** (`react`, `react-dom`): ไลบรารีหลักในการสร้าง UI แบบ Component-based
- **Vite 6** (`vite`, `@vitejs/plugin-react`): Fast Build Tool & Development Server พร้อม Hot Module Replacement (HMR)

### UI, Charts & Icons
- **Chart.js** (`chart.js ^4.4.8`): ใช้สำหรับวาดกราฟเกจ Gauge กึ่งวงกลม (pH, DO) และกราฟเส้นแนวโน้มย้อนหลัง
- **React-Chartjs-2** (`react-chartjs-2 ^5.3.0`): React wrapper สำหรับ Chart.js
- **Lucide React** (`lucide-react ^1.16.0`): ไอคอน SVG ดีไซน์โมเดิร์น (เช่น Dashboard, History, Settings, Bell, etc.)
- **Vanilla CSS**: สไตล์ Glassmorphism Dark Mode โทนสีนีออน ออกแบบโดยตรงใน `src/index.css`

---

## 3. ตัวแปรสภาพแวดล้อม (Environment Variables)
ตั้งค่าผ่านไฟล์ `.env` ที่ root ของโปรเจกต์ โดยตัวแปรทั้งหมดต้องขึ้นต้นด้วย `VITE_`:

| ตัวแปร | ค่าเริ่มต้น | ความหมาย / หน้าที่ |
| :--- | :--- | :--- |
| `VITE_APP_TITLE` | `HydroMonitor - ระบบติดตามคุณภาพน้ำเสีย` | ชื่อของระบบที่แสดงบนเว็บ |
| `VITE_APP_VERSION` | `1.2.0` | เวอร์ชันปัจจุบันของระบบ |
| `VITE_HOSPITAL_NAME` | `โรงพยาบาลพระนั่งเกล้า` | สถานที่ติดตั้ง / ชื่อโรงพยาบาลต้นแบบ |
| `VITE_DEFAULT_LANG` | `th` | ภาษาเริ่มต้น (`th` หรือ `en`) |
| `VITE_API_BASE_URL` | `http://localhost:8000/api` | REST API URL สำหรับดึงข้อมูลจาก Backend / ฐานข้อมูลจริง |
| `VITE_WS_URL` | `ws://localhost:8000/ws` | WebSocket URL สำหรับรับข้อมูลเซ็นเซอร์แบบ Real-time |
| `VITE_ENABLE_MOCK` | `true` | กำหนดให้ใช้ข้อมูลจำลองและ LocalStorage (`true`/`false`) |
| `VITE_REFRESH_INTERVAL` | `5000` | ความถี่ในการรีเฟรชข้อมูล (มิลลิวินาที) |

---

## 4. พารามิเตอร์คุณภาพน้ำที่ระบบตรวจวัด (Water Quality Parameters)

ระบบรองรับการแสดงผลทั้ง **ก่อนบำบัด (Before Treatment)** และ **หลังบำบัด (After Treatment)**:

1. **pH (ค่าความเป็นกรด-ด่าง)**: ช่วงปกติ 5.5 - 9.0 (แสดงผลด้วยเกจ Gauge)
2. **DO (Dissolved Oxygen)**: ปริมาณออกซิเจนที่ละลายในน้ำ (mg/L) (แสดงผลด้วยเกจ Gauge)
3. **SS / TSS (Suspended Solids)**: สารแขวนลอยในน้ำเสีย (mg/L)
4. **Nitrite ($NO_2^-$)**: ไนไตรต์ (mg/L)
5. **Nitrate ($NO_3^-$)**: ไนเตรต (mg/L)
6. **Phosphate ($PO_4^{3-})$**: ฟอสเฟต (mg/L)
7. **Water Level In / Out**: ระดับน้ำเข้าและน้ำออก (cm)

---

## 5. ความต้องการสำหรับต่อใช้งานจริงกับฮาร์ดแวร์ / IoT (Hardware Integration)
หากต้องการนำระบบนี้ไปเชื่อมต่อกับหน้างานจริง (โรงพยาบาลพระนั่งเกล้า):

1. **เซ็นเซอร์วัดคุณภาพน้ำ (Sensors)**:
   - โพรบวัด pH แบบอุตสาหกรรม (Industrial pH Electrode)
   - โพรบวัดค่าออกซิเจนในน้ำ DO (Optical or Galvanic DO Probe)
   - เซ็นเซอร์วัดความขุ่น/สารแขวนลอย Turbidity/TSS Sensor
   - เซ็นเซอร์วัดระดับน้ำแบบอัลตราโซนิก (Ultrasonic Level Sensor)
2. **บอร์ดควบคุม / IoT Gateway**:
   - บอร์ดรับสัญญาณอะนาล็อก/ดิจิทัล เช่น ESP32, STM32, Raspberry Pi หรือ Industrial PLC
   - รองรับการแปลงสัญญาณ RS485 / Modbus RTU จากเซ็นเซอร์
3. **ช่องทางส่งข้อมูล (Telemetry Protocol)**:
   - ส่งผ่าน MQTT Broker (เช่น Mosquitto, EMQX) หรือ
   - ส่งผ่าน HTTP REST API (POST ข้อมูลทุก 1-5 นาที) เข้าสู่ Database (MySQL / PostgreSQL / InfluxDB)
