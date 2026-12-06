-- ==============================================================================
-- HydroMonitor - Full Admin Edit Permissions (Devices + Users)
-- รันไฟล์นี้ไฟล์เดียวใน Supabase SQL Editor เพื่อเปิดสิทธิ์ให้ admin และ superadmin:
-- 1. หน้าจัดการอุปกรณ์ (public.station):
--    - admin และ superadmin เพิ่ม แก้ไขได้ครบทุกช่อง (station_name, device_type,
--      device_code, hospital_id, firmware_version) และลบสถานีได้
--    - ไม่แก้ไขโครงสร้างตารางของเพื่อน (ไม่ ALTER/DROP ตาราง)
--    - ไม่เปิดสิทธิ์ตาราง station_credential
-- 2. หน้าจัดการผู้ใช้ (public.user_profiles):
--    - admin เพิ่ม/แก้ไข/ลบ/เปลี่ยนสิทธิ์ได้ถึงระดับ admin และเปลี่ยนโรงพยาบาลได้ทุกแห่ง
--    - ยังป้องกันไม่ให้ admin แก้ไข ลบ หรือแต่งตั้งระดับ superadmin และห้ามลบบัญชีตัวเอง
-- ==============================================================================

-- ==========================================
-- 1. ฟังก์ชันช่วยตรวจสิทธิ์ (SECURITY DEFINER กัน RLS วนลูป)
-- ==========================================
CREATE OR REPLACE FUNCTION public.current_hydro_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT role
    FROM public.user_profiles
    WHERE auth_user_id = auth.uid()
      AND status = 'approved'
    LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.is_hydro_superadmin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.user_profiles
        WHERE auth_user_id = auth.uid()
          AND status = 'approved'
          AND role = 'superadmin'
    );
$$;

CREATE OR REPLACE FUNCTION public.is_hydro_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.user_profiles
        WHERE auth_user_id = auth.uid()
          AND status = 'approved'
          AND role IN ('superadmin', 'admin')
    );
$$;

-- ==========================================
-- 2. สิทธิ์จัดการสถานีบน public.station (สำหรับ admin และ superadmin)
--    (ไม่ ALTER ตาราง station และไม่แตะ station_credential)
-- ==========================================
GRANT SELECT ON public.station TO authenticated;
GRANT INSERT (hospital_id, station_name, device_type, device_code, firmware_version)
    ON public.station TO authenticated;
GRANT UPDATE (hospital_id, station_name, device_type, device_code, firmware_version)
    ON public.station TO authenticated;
GRANT DELETE ON public.station TO authenticated;

-- เปิดสิทธิ์ sequence ของ station_id แบบอัตโนมัติ (รองรับทั้ง SERIAL และ IDENTITY)
DO $$
DECLARE
    v_seq TEXT;
BEGIN
    SELECT pg_get_serial_sequence('public.station', 'station_id') INTO v_seq;
    IF v_seq IS NOT NULL THEN
        EXECUTE format('GRANT USAGE, SELECT ON SEQUENCE %s TO authenticated', v_seq);
    END IF;
END $$;

-- ลบ policy เก่าบน public.station (ถ้ามี) แล้วสร้างชุดใหม่สำหรับ admin/superadmin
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

-- ==========================================
-- 3. สิทธิ์จัดการผู้ใช้บน public.user_profiles
--    - superadmin: จัดการได้ทุกระดับและทุกโรงพยาบาล (ห้ามลบตัวเอง)
--    - admin: จัดการได้ทุกโรงพยาบาลและระดับ admin / user / viewer
--      (ห้ามแก้ไข ลบ หรือแต่งตั้ง superadmin และห้ามลบตัวเอง)
-- ==========================================
DROP POLICY IF EXISTS "Users read own profile or admin reads all" ON public.user_profiles;
CREATE POLICY "Users read own profile or admin reads all"
    ON public.user_profiles FOR SELECT TO authenticated
    USING (
        auth_user_id = auth.uid()
        OR lower(email) = lower(auth.jwt()->>'email')
        OR public.is_hydro_admin()
    );

DROP POLICY IF EXISTS "Admin manages user_profiles insert" ON public.user_profiles;
CREATE POLICY "Admin manages user_profiles insert"
    ON public.user_profiles FOR INSERT TO authenticated
    WITH CHECK (
        public.is_hydro_superadmin()
        OR (
            public.current_hydro_role() = 'admin'
            AND role IN ('admin', 'user', 'viewer')
        )
    );

DROP POLICY IF EXISTS "Admin manages user_profiles update" ON public.user_profiles;
CREATE POLICY "Admin manages user_profiles update"
    ON public.user_profiles FOR UPDATE TO authenticated
    USING (
        public.is_hydro_superadmin()
        OR (
            public.current_hydro_role() = 'admin'
            AND role IN ('admin', 'user', 'viewer')
        )
    )
    WITH CHECK (
        public.is_hydro_superadmin()
        OR (
            public.current_hydro_role() = 'admin'
            AND role IN ('admin', 'user', 'viewer')
        )
    );

DROP POLICY IF EXISTS "Admin manages user_profiles delete" ON public.user_profiles;
CREATE POLICY "Admin manages user_profiles delete"
    ON public.user_profiles FOR DELETE TO authenticated
    USING (
        (public.is_hydro_superadmin() AND (auth_user_id IS DISTINCT FROM auth.uid()))
        OR (
            public.current_hydro_role() = 'admin'
            AND role IN ('admin', 'user', 'viewer')
            AND (auth_user_id IS DISTINCT FROM auth.uid())
        )
    );
