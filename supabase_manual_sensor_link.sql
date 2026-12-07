-- ==============================================================================
-- HydroMonitor - Link Manual Lab Measurements to Sensor Readings
-- เพิ่มคอลัมน์ sensor_record_id เฉพาะในตารางใหม่ของเว็บ (public.manual_measurements)
-- - ไม่แก้ไขโครงสร้าง 4 ตารางเดิมของเพื่อน (hospital, station, measurement_data, station_credential)
-- - ON DELETE SET NULL เพื่อให้ข้อมูลผลแล็บไม่หายหากข้อมูลเซ็นเซอร์ถูกลบในอนาคต
-- - Partial UNIQUE index ป้องกันการบันทึกผลแล็บซ้ำหลายแถวในรอบเซ็นเซอร์เดียวกัน (1 รอบ = 1 ชุดผลแล็บ)
-- ==============================================================================

-- 1. เพิ่มคอลัมน์เชื่อมไปยัง record_id ของตาราง measurement_data
ALTER TABLE public.manual_measurements
    ADD COLUMN IF NOT EXISTS sensor_record_id BIGINT
    REFERENCES public.measurement_data(record_id)
    ON DELETE SET NULL;

-- 2. ป้องกันการผูกหลายแถวเข้ากับ sensor_record_id เดียวกัน (อนุญาต NULL สำหรับกรณีกรอกกำหนดเวลาเอง)
CREATE UNIQUE INDEX IF NOT EXISTS idx_manual_measurements_sensor_record_id
    ON public.manual_measurements (sensor_record_id)
    WHERE sensor_record_id IS NOT NULL;

-- 3. Index ช่วยค้นหาและจับคู่ตาม mode + measured_at ได้รวดเร็ว
CREATE INDEX IF NOT EXISTS idx_manual_measurements_mode_measured_at
    ON public.manual_measurements (mode, measured_at DESC);

-- 4. จับคู่ย้อนหลังอัตโนมัติสำหรับแถวเก่าที่มี station_id และ measured_at ตรงกับ measurement_data พอดี
UPDATE public.manual_measurements AS m
SET sensor_record_id = md.record_id
FROM public.measurement_data AS md
WHERE m.sensor_record_id IS NULL
  AND m.station_id IS NOT NULL
  AND m.station_id = md.station_id
  AND m.measured_at = md.measured_at
  AND NOT EXISTS (
      SELECT 1
      FROM public.manual_measurements AS existing
      WHERE existing.sensor_record_id = md.record_id
  );

