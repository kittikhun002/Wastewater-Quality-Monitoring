-- ==============================================================================
-- HydroMonitor - Google (Gmail) & LINE (LIFF) Social Auth Setup
-- ปรับเฉพาะตารางใหม่ของหน้าเว็บ (public.user_profiles) และ Trigger handle_new_auth_user()
-- - ไม่แก้ไขโครงสร้าง 4 ตารางเดิมของเพื่อน (hospital, station, measurement_data, station_credential)
-- - ผู้ใช้ใหม่จากทั้ง Google และ LINE เริ่มต้นที่ role = 'user', status = 'pending' รอ Admin อนุมัติเสมอ
-- ==============================================================================

-- 1. เพิ่มคอลัมน์รองรับ Social Login บน public.user_profiles
ALTER TABLE public.user_profiles
    ADD COLUMN IF NOT EXISTS auth_provider TEXT NOT NULL DEFAULT 'email',
    ADD COLUMN IF NOT EXISTS line_user_id TEXT,
    ADD COLUMN IF NOT EXISTS line_display_name TEXT,
    ADD COLUMN IF NOT EXISTS line_picture_url TEXT,
    ADD COLUMN IF NOT EXISTS avatar_url TEXT;

-- สร้าง Unique Index บน line_user_id (เฉพาะแถวที่ไม่เป็น NULL)
CREATE UNIQUE INDEX IF NOT EXISTS idx_user_profiles_line_user_id
    ON public.user_profiles (line_user_id)
    WHERE line_user_id IS NOT NULL;

-- อัปเดต CHECK constraint ของ auth_provider (รองรับ email, google, line)
DO $$
DECLARE
    v_constraint TEXT;
BEGIN
    SELECT conname INTO v_constraint
    FROM pg_constraint
    WHERE conrelid = 'public.user_profiles'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%auth_provider%';

    IF v_constraint IS NOT NULL THEN
        EXECUTE format('ALTER TABLE public.user_profiles DROP CONSTRAINT %I', v_constraint);
    END IF;
END $$;

ALTER TABLE public.user_profiles
    ADD CONSTRAINT user_profiles_auth_provider_check
    CHECK (auth_provider IN ('email', 'google', 'line'));

-- 2. อัปเกรด Trigger เชื่อม auth.users -> public.user_profiles ให้รองรับ Google OAuth และ LINE
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_email TEXT := lower(trim(NEW.email));
    v_provider TEXT := CASE
        WHEN COALESCE(NEW.raw_user_meta_data->>'auth_provider', '') = 'line' THEN 'line'
        WHEN COALESCE(NEW.raw_app_meta_data->>'provider', '') = 'google' THEN 'google'
        ELSE 'email'
    END;
    v_line_user_id TEXT := NULLIF(trim(NEW.raw_user_meta_data->>'line_user_id'), '');
    v_name TEXT := COALESCE(
        NULLIF(trim(NEW.raw_user_meta_data->>'full_name'), ''),
        NULLIF(trim(NEW.raw_user_meta_data->>'name'), ''),
        split_part(v_email, '@', 1)
    );
    v_avatar TEXT := COALESCE(
        NULLIF(trim(NEW.raw_user_meta_data->>'avatar_url'), ''),
        NULLIF(trim(NEW.raw_user_meta_data->>'picture'), '')
    );
    v_hospital_id BIGINT := CASE
        WHEN COALESCE(NEW.raw_user_meta_data->>'hospital_id', '') ~ '^[0-9]+$'
            THEN (NEW.raw_user_meta_data->>'hospital_id')::BIGINT
        ELSE 1
    END;
BEGIN
    -- กรณี 1: เป็นบัญชี LINE ที่ถูกสร้างแถวใน user_profiles ไว้แล้ว ให้ผูก auth_user_id เข้าแถวเดิม
    IF v_line_user_id IS NOT NULL THEN
        UPDATE public.user_profiles
        SET
            auth_user_id = NEW.id,
            full_name = COALESCE(NULLIF(full_name, ''), v_name),
            avatar_url = COALESCE(avatar_url, v_avatar)
        WHERE line_user_id = v_line_user_id
          AND auth_user_id IS NULL;

        IF FOUND THEN
            RETURN NEW;
        END IF;
    END IF;

    -- กรณี 2: อีเมลนี้มีใน user_profiles อยู่แล้ว (เช่น แอดมินเพิ่มไว้ล่วงหน้า) -> ผูก auth_user_id โดยคง role/status เดิม
    UPDATE public.user_profiles
    SET
        auth_user_id = NEW.id,
        full_name = COALESCE(NULLIF(full_name, ''), v_name),
        avatar_url = COALESCE(avatar_url, v_avatar),
        auth_provider = CASE
            WHEN auth_provider = 'email' AND v_provider <> 'email' THEN v_provider
            ELSE auth_provider
        END
    WHERE lower(email) = v_email
      AND auth_user_id IS NULL;

    -- กรณี 3: ผู้ใช้ใหม่ (ทั้ง Email และ Google) -> สร้างคำขอ status = 'pending', role = 'user' รอแอดมินอนุมัติ
    IF NOT FOUND THEN
        INSERT INTO public.user_profiles (
            auth_user_id,
            hospital_id,
            full_name,
            email,
            role,
            status,
            auth_provider,
            line_user_id,
            line_display_name,
            line_picture_url,
            avatar_url,
            requested_at
        )
        VALUES (
            NEW.id,
            v_hospital_id,
            v_name,
            v_email,
            'user',
            'pending',
            v_provider,
            v_line_user_id,
            CASE WHEN v_provider = 'line' THEN v_name ELSE NULL END,
            CASE WHEN v_provider = 'line' THEN v_avatar ELSE NULL END,
            v_avatar,
            timezone('utc'::text, now())
        );
    END IF;

    RETURN NEW;
END;
$$;
