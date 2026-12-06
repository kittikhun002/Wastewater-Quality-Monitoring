-- ==============================================================================
-- HydroMonitor - Supabase Auth Trigger & RLS Security Setup
-- ทำ 3 อย่าง (ไม่แก้โครงสร้าง 4 ตารางเดิมของเพื่อน และไม่เปิด station_credential):
-- 1. เปิดสิทธิ์ "อ่านอย่างเดียว (SELECT)" บน hospital, station, measurement_data
--    ให้ role `authenticated` (เพราะเมื่อล็อกอินจริง Role จะเปลี่ยนจาก anon -> authenticated)
-- 2. สร้าง Trigger เชื่อม auth.users -> public.user_profiles อัตโนมัติตอนสมัครสมาชิก
--    - ถ้าอีเมลมีอยู่แล้วใน user_profiles (เช่น admin@hydro.com หรือที่แอดมินเพิ่มไว้) จะผูก auth_user_id ให้ทันที
--    - ถ้าเป็นอีเมลใหม่ จะสร้างแถวใหม่สถานะ 'pending' รอแอดมินอนุมัติ
-- 3. ล็อกสิทธิ์ RLS บน 3 ตารางใหม่ (manual_measurements, user_profiles, system_logs)
--    ให้เข้าถึงได้เฉพาะผู้ใช้ที่ล็อกอินจริงและได้รับการอนุมัติแล้วเท่านั้น
-- ==============================================================================

-- ==========================================
-- 1. เปิดสิทธิ์อ่านอย่างเดียวให้ผู้ใช้ที่ล็อกอินแล้ว (authenticated) บน 3 ตารางเซ็นเซอร์
--    (ไม่แก้ตาราง ไม่เขียนข้อมูล ไม่แตะ station_credential)
-- ==========================================
GRANT USAGE ON SCHEMA public TO authenticated;
GRANT SELECT ON public.hospital, public.station, public.measurement_data TO authenticated;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'hospital' AND policyname = 'Allow authenticated read hospital'
    ) THEN
        CREATE POLICY "Allow authenticated read hospital"
            ON public.hospital FOR SELECT TO authenticated USING (true);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'station' AND policyname = 'Allow authenticated read station'
    ) THEN
        CREATE POLICY "Allow authenticated read station"
            ON public.station FOR SELECT TO authenticated USING (true);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'measurement_data' AND policyname = 'Allow authenticated read measurement_data'
    ) THEN
        CREATE POLICY "Allow authenticated read measurement_data"
            ON public.measurement_data FOR SELECT TO authenticated USING (true);
    END IF;
END $$;

-- ==========================================
-- 2. Trigger เชื่อม auth.users -> public.user_profiles อัตโนมัติตอนสมัครสมาชิก
-- ==========================================
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_email TEXT := lower(trim(NEW.email));
    v_name TEXT := COALESCE(
        NULLIF(trim(NEW.raw_user_meta_data->>'full_name'), ''),
        split_part(v_email, '@', 1)
    );
    v_hospital_id BIGINT := CASE
        WHEN COALESCE(NEW.raw_user_meta_data->>'hospital_id', '') ~ '^[0-9]+$'
            THEN (NEW.raw_user_meta_data->>'hospital_id')::BIGINT
        ELSE 1
    END;
BEGIN
    -- ถ้าอีเมลนี้มีใน user_profiles อยู่แล้ว (เช่น admin@hydro.com หรือแอดมินเพิ่มไว้ล่วงหน้า)
    -- ให้เชื่อม auth_user_id เข้ากับแถวเดิมโดยรักษา role และ status เดิมไว้
    UPDATE public.user_profiles
    SET
        auth_user_id = NEW.id,
        full_name = COALESCE(NULLIF(full_name, ''), v_name)
    WHERE lower(email) = v_email
      AND auth_user_id IS NULL;

    -- ถ้ายังไม่มีใน user_profiles ให้สร้างเป็นคำขอใหม่ (status = 'pending') รอแอดมินอนุมัติ
    IF NOT FOUND THEN
        INSERT INTO public.user_profiles (
            auth_user_id,
            hospital_id,
            full_name,
            email,
            role,
            status,
            requested_at
        )
        VALUES (
            NEW.id,
            v_hospital_id,
            v_name,
            v_email,
            'user',
            'pending',
            timezone('utc'::text, now())
        );
    END IF;

    RETURN NEW;
END;
$$;

-- ผูก Trigger กับ auth.users (รันซ้ำได้อย่างปลอดภัย)
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_trigger
        WHERE tgname = 'on_auth_user_created_hydro'
    ) THEN
        CREATE TRIGGER on_auth_user_created_hydro
            AFTER INSERT ON auth.users
            FOR EACH ROW
            EXECUTE FUNCTION public.handle_new_auth_user();
    END IF;
END $$;

-- เชื่อม auth_user_id ให้กับบัญชีที่อาจถูกสร้างใน Authentication ก่อนรันสคริปต์นี้
UPDATE public.user_profiles p
SET auth_user_id = u.id
FROM auth.users u
WHERE lower(p.email) = lower(u.email)
  AND p.auth_user_id IS NULL;

-- ==========================================
-- 3. ฟังก์ชันช่วยตรวจสิทธิ์ (ใช้ SECURITY DEFINER เพื่อไม่ให้ RLS วนลูป)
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
          AND role = 'admin'
    );
$$;

-- ==========================================
-- 4. ล็อกสิทธิ์ RLS บน 3 ตารางใหม่ (ยกเลิกสิทธิ์สาธารณะของ anon)
-- ==========================================
REVOKE ALL ON public.manual_measurements, public.user_profiles, public.system_logs FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE
    ON public.manual_measurements, public.user_profiles, public.system_logs
    TO authenticated;

GRANT USAGE, SELECT
    ON SEQUENCE
        public.manual_measurements_id_seq,
        public.user_profiles_user_id_seq,
        public.system_logs_log_id_seq
    TO authenticated;

-- ลบ policy เปิดสาธารณะเดิม (ของ 3 ตารางใหม่เท่านั้น) แล้วสร้าง policy แบบตรวจสิทธิ์จริง
DROP POLICY IF EXISTS "Allow web access on user_profiles" ON public.user_profiles;
DROP POLICY IF EXISTS "Allow web access on manual_measurements" ON public.manual_measurements;
DROP POLICY IF EXISTS "Allow web access on system_logs" ON public.system_logs;

-- user_profiles: ดูข้อมูลตัวเองได้ หรือแอดมินดู/จัดการได้ทั้งหมด
DROP POLICY IF EXISTS "Users read own profile or admin reads all" ON public.user_profiles;
CREATE POLICY "Users read own profile or admin reads all"
    ON public.user_profiles FOR SELECT TO authenticated
    USING (auth_user_id = auth.uid() OR lower(email) = lower(auth.jwt()->>'email') OR public.is_hydro_admin());

DROP POLICY IF EXISTS "Admin manages user_profiles insert" ON public.user_profiles;
CREATE POLICY "Admin manages user_profiles insert"
    ON public.user_profiles FOR INSERT TO authenticated
    WITH CHECK (public.is_hydro_admin());

DROP POLICY IF EXISTS "Admin manages user_profiles update" ON public.user_profiles;
CREATE POLICY "Admin manages user_profiles update"
    ON public.user_profiles FOR UPDATE TO authenticated
    USING (public.is_hydro_admin())
    WITH CHECK (public.is_hydro_admin());

DROP POLICY IF EXISTS "Admin manages user_profiles delete" ON public.user_profiles;
CREATE POLICY "Admin manages user_profiles delete"
    ON public.user_profiles FOR DELETE TO authenticated
    USING (public.is_hydro_admin());

-- manual_measurements: ผู้ใช้ที่อนุมัติแล้วอ่านได้, admin/user บันทึก/แก้ไข/ลบได้ (viewer อ่านอย่างเดียว)
DROP POLICY IF EXISTS "Approved users read manual_measurements" ON public.manual_measurements;
CREATE POLICY "Approved users read manual_measurements"
    ON public.manual_measurements FOR SELECT TO authenticated
    USING (public.is_hydro_approved());

DROP POLICY IF EXISTS "Staff and admin insert manual_measurements" ON public.manual_measurements;
CREATE POLICY "Staff and admin insert manual_measurements"
    ON public.manual_measurements FOR INSERT TO authenticated
    WITH CHECK (public.current_hydro_role() IN ('admin', 'user'));

DROP POLICY IF EXISTS "Staff and admin update manual_measurements" ON public.manual_measurements;
CREATE POLICY "Staff and admin update manual_measurements"
    ON public.manual_measurements FOR UPDATE TO authenticated
    USING (public.current_hydro_role() IN ('admin', 'user'))
    WITH CHECK (public.current_hydro_role() IN ('admin', 'user'));

DROP POLICY IF EXISTS "Staff and admin delete manual_measurements" ON public.manual_measurements;
CREATE POLICY "Staff and admin delete manual_measurements"
    ON public.manual_measurements FOR DELETE TO authenticated
    USING (public.current_hydro_role() IN ('admin', 'user'));

-- system_logs: แอดมินอ่านได้ทั้งหมด, ผู้ใช้ที่อนุมัติแล้วเพิ่ม log ได้ (ห้ามแก้/ลบ)
DROP POLICY IF EXISTS "Admin reads system_logs" ON public.system_logs;
CREATE POLICY "Admin reads system_logs"
    ON public.system_logs FOR SELECT TO authenticated
    USING (public.is_hydro_admin());

DROP POLICY IF EXISTS "Approved users insert system_logs" ON public.system_logs;
CREATE POLICY "Approved users insert system_logs"
    ON public.system_logs FOR INSERT TO authenticated
    WITH CHECK (public.is_hydro_approved());
