-- ==============================================================================
-- HydroMonitor - SuperAdmin Role & Multi-Hospital RLS Upgrade
-- เพิ่มสิทธิ์ระดับ 4: superadmin > admin > user > viewer
-- หมายเหตุ: แก้ไขเฉพาะ 3 ตารางใหม่ (user_profiles, manual_measurements, system_logs)
-- ไม่แตะ 4 ตารางเดิมของเพื่อน (hospital, station, measurement_data, station_credential)
-- ==============================================================================

-- ==========================================
-- 1. อัปเดต CHECK constraint บน user_profiles.role ให้รองรับ 'superadmin'
-- ==========================================
DO $$
DECLARE
    v_constraint TEXT;
BEGIN
    SELECT conname INTO v_constraint
    FROM pg_constraint
    WHERE conrelid = 'public.user_profiles'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%role%';

    IF v_constraint IS NOT NULL THEN
        EXECUTE format('ALTER TABLE public.user_profiles DROP CONSTRAINT %I', v_constraint);
    END IF;
END $$;

ALTER TABLE public.user_profiles
    ADD CONSTRAINT user_profiles_role_check
    CHECK (role IN ('superadmin', 'admin', 'user', 'viewer'));

-- อัปเกรดบัญชี admin@hydro.com เป็น superadmin เริ่มต้น
UPDATE public.user_profiles
SET role = 'superadmin'
WHERE lower(email) = 'admin@hydro.com';

-- ==========================================
-- 2. อัปเดตฟังก์ชันช่วยตรวจสิทธิ์ (SECURITY DEFINER กัน RLS วนลูป)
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

CREATE OR REPLACE FUNCTION public.current_hydro_hospital_id()
RETURNS BIGINT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT hospital_id
    FROM public.user_profiles
    WHERE auth_user_id = auth.uid()
      AND status = 'approved'
    LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.is_hydro_approved()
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
    );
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
-- 3. อัปเดตกฎ RLS ให้แยกสิทธิ์ superadmin vs admin ชัดเจน
-- ==========================================

-- 3.1 user_profiles
--   - ดูข้อมูลตัวเองได้
--   - superadmin: ดู/เพิ่ม/แก้/ลบ ได้ทุกโรงพยาบาลและทุกสิทธิ์ (ห้ามลบตัวเอง)
--   - admin: ดู/เพิ่ม/แก้/ลบ ได้ทุกโรงพยาบาล และจัดการได้ถึงระดับ admin / user / viewer
--     (ห้าม admin แต่งตั้ง แก้ไข หรือลบ superadmin และห้ามลบตัวเอง)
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

-- 3.2 manual_measurements
--   - superadmin: ดูและบันทึกได้ทุกโรงพยาบาล
--   - admin/user: ดูและบันทึกได้เฉพาะโรงพยาบาลตัวเอง
--   - viewer: อ่านได้อย่างเดียวเฉพาะโรงพยาบาลตัวเอง
DROP POLICY IF EXISTS "Approved users read manual_measurements" ON public.manual_measurements;
CREATE POLICY "Approved users read manual_measurements"
    ON public.manual_measurements FOR SELECT TO authenticated
    USING (
        public.is_hydro_superadmin()
        OR (public.is_hydro_approved() AND hospital_id = public.current_hydro_hospital_id())
    );

DROP POLICY IF EXISTS "Staff and admin insert manual_measurements" ON public.manual_measurements;
CREATE POLICY "Staff and admin insert manual_measurements"
    ON public.manual_measurements FOR INSERT TO authenticated
    WITH CHECK (
        public.is_hydro_superadmin()
        OR (
            public.current_hydro_role() IN ('admin', 'user')
            AND hospital_id = public.current_hydro_hospital_id()
        )
    );

DROP POLICY IF EXISTS "Staff and admin update manual_measurements" ON public.manual_measurements;
CREATE POLICY "Staff and admin update manual_measurements"
    ON public.manual_measurements FOR UPDATE TO authenticated
    USING (
        public.is_hydro_superadmin()
        OR (
            public.current_hydro_role() IN ('admin', 'user')
            AND hospital_id = public.current_hydro_hospital_id()
        )
    )
    WITH CHECK (
        public.is_hydro_superadmin()
        OR (
            public.current_hydro_role() IN ('admin', 'user')
            AND hospital_id = public.current_hydro_hospital_id()
        )
    );

DROP POLICY IF EXISTS "Staff and admin delete manual_measurements" ON public.manual_measurements;
CREATE POLICY "Staff and admin delete manual_measurements"
    ON public.manual_measurements FOR DELETE TO authenticated
    USING (
        public.is_hydro_superadmin()
        OR (
            public.current_hydro_role() IN ('admin', 'user')
            AND hospital_id = public.current_hydro_hospital_id()
        )
    );

-- 3.3 system_logs
--   - superadmin: อ่าน log ได้ทุกโรงพยาบาล
--   - admin: อ่าน log ได้เฉพาะโรงพยาบาลตัวเอง
--   - ผู้ใช้ที่อนุมัติแล้ว: เพิ่ม log ได้เฉพาะโรงพยาบาลตัวเอง
DROP POLICY IF EXISTS "Admin reads system_logs" ON public.system_logs;
CREATE POLICY "Admin reads system_logs"
    ON public.system_logs FOR SELECT TO authenticated
    USING (
        public.is_hydro_superadmin()
        OR (public.current_hydro_role() = 'admin' AND hospital_id = public.current_hydro_hospital_id())
    );

DROP POLICY IF EXISTS "Approved users insert system_logs" ON public.system_logs;
CREATE POLICY "Approved users insert system_logs"
    ON public.system_logs FOR INSERT TO authenticated
    WITH CHECK (
        public.is_hydro_superadmin()
        OR (public.is_hydro_approved() AND hospital_id = public.current_hydro_hospital_id())
    );
