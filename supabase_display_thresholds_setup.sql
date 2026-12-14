-- ==============================================================================
-- HydroMonitor - Per-User Display Standard Thresholds (Dashboard + History + 3D)
-- เพิ่มคอลัมน์ display_thresholds JSONB เฉพาะบนตารางฝั่งเว็บเรา (public.user_alert_settings)
-- - ไม่แก้ไขหรือลบโครงสร้าง 4 ตารางเดิมของเพื่อน (hospital, station, measurement_data, station_credential)
-- - ไม่แตะตาราง station_credential
-- - ไม่เปลี่ยนแปลงสวิตช์รับแจ้งเตือน LINE (enabled) ของผู้ใช้
-- ==============================================================================

ALTER TABLE public.user_alert_settings
    ADD COLUMN IF NOT EXISTS display_thresholds JSONB NULL;
