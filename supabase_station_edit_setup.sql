-- ==============================================================================
-- HydroMonitor - Station Permissions on public.station (Admin & SuperAdmin)
-- 1. INSERT / UPDATE (hospital_id, station_name, device_type, device_code, firmware_version)
-- 2. DELETE (ลบสถานีได้ หากไม่มีข้อมูลเซ็นเซอร์ผูกอยู่)
-- - ไม่แก้ไขโครงสร้างตาราง station (ไม่ ALTER/DROP ตารางของเพื่อน)
-- - ไม่เปิดสิทธิ์ตาราง station_credential (หลังเพิ่มสถานีให้ทีมฮาร์ดแวร์ออก token_hash ต่อ)
-- ==============================================================================

-- 1. เปิดสิทธิ์บน public.station ให้ role authenticated
GRANT SELECT ON public.station TO authenticated;
GRANT INSERT (hospital_id, station_name, device_type, device_code, firmware_version)
    ON public.station TO authenticated;
GRANT UPDATE (hospital_id, station_name, device_type, device_code, firmware_version)
    ON public.station TO authenticated;
GRANT DELETE ON public.station TO authenticated;

-- 2. เปิดสิทธิ์ sequence ของ station_id แบบอัตโนมัติ (รองรับทั้ง SERIAL และ IDENTITY)
DO $$
DECLARE
    v_seq TEXT;
BEGIN
    SELECT pg_get_serial_sequence('public.station', 'station_id') INTO v_seq;
    IF v_seq IS NOT NULL THEN
        EXECUTE format('GRANT USAGE, SELECT ON SEQUENCE %s TO authenticated', v_seq);
    END IF;
END $$;

-- 3. ล้าง policy เดิม (ถ้ามี) แล้วสร้าง RLS Policy ให้ admin และ superadmin จัดการสถานีได้ครบ
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'station' AND policyname = 'Admin updates station name') THEN
        DROP POLICY "Admin updates station name" ON public.station;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'station' AND policyname = 'Admin updates station') THEN
        DROP POLICY "Admin updates station" ON public.station;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'station' AND policyname = 'SuperAdmin inserts station') THEN
        DROP POLICY "SuperAdmin inserts station" ON public.station;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'station' AND policyname = 'Admin inserts station') THEN
        DROP POLICY "Admin inserts station" ON public.station;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'station' AND policyname = 'Admin deletes station') THEN
        DROP POLICY "Admin deletes station" ON public.station;
    END IF;
END $$;

CREATE POLICY "Admin inserts station"
    ON public.station
    FOR INSERT
    TO authenticated
    WITH CHECK (public.is_hydro_admin());

CREATE POLICY "Admin updates station"
    ON public.station
    FOR UPDATE
    TO authenticated
    USING (public.is_hydro_admin())
    WITH CHECK (public.is_hydro_admin());

CREATE POLICY "Admin deletes station"
    ON public.station
    FOR DELETE
    TO authenticated
    USING (public.is_hydro_admin());
