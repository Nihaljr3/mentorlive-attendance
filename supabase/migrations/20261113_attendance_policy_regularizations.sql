-- ==============================================================================
-- Migration: Mentor Live Attendance Policy 2.0 & Regularizations Schema
-- File: supabase/migrations/20261113_attendance_policy_regularizations.sql
-- Revision: 5 (Pre-Migration Verified: Live Schema Match, Mandatory Reviewer Identity, Exact RLS)
--
-- Security & Verification Summary:
--   1. Targeted Constraint Update: Directly targets 'attendance_status_check'
--      (verified in live PostgreSQL as: CHECK ((status = ANY (ARRAY['present', 'late', 'incomplete']))))
--      and cleanly expands it to allow 'half_day', leaving all other constraints intact.
--   2. Additive office_settings Migration: Matches existing live table schema
--      (id boolean PK) and preserves all existing production columns and values.
--      Safely adds Policy 2.0 configuration columns with defaults. Zero data overwrite.
--   3. Exact RLS Preservation: Re-applies exact live production policies
--      "Authenticated users view office settings" and "Admin updates office settings"
--      using public.is_admin(), preserving existing permissions without duplicates.
--   4. Mandatory Service-Role Reviewer Identity: If a review is performed via service-role,
--      an explicit, valid active administrator UUID is strictly required in reviewed_by.
--      Missing or non-admin reviewer UUIDs are rejected. reviewed_by and reviewed_at
--      are guaranteed to be populated under all circumstances.
--   5. Full Audit Immutability: Uses ON DELETE RESTRICT on all foreign keys.
--      Finalized requests (approved/rejected) and employee reasons/timestamps can
--      never be altered by any role.
--   6. Hardened Review RPC: review_attendance_regularization() verifies admin identity,
--      runs with fixed search_path, is revoked from PUBLIC/anon, and routes through
--      the BEFORE UPDATE trigger for database-engine-level enforcement.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- Step 1: Safely extend attendance table status constraint to allow 'half_day'
-- ------------------------------------------------------------------------------
-- Target ONLY the exact constraint named 'attendance_status_check'.
-- Drops only that constraint if it exists and recreates it with the four allowed statuses:
--   present, late, incomplete, half_day.
-- Leaves primary key, foreign keys, unique (user_id, attendance_date),
-- checkout ordering, check-in requirements, and RLS policies completely untouched.
ALTER TABLE public.attendance
    DROP CONSTRAINT IF EXISTS attendance_status_check;

ALTER TABLE public.attendance
    ADD CONSTRAINT attendance_status_check
    CHECK (status IN ('present', 'late', 'incomplete', 'half_day'));

-- ------------------------------------------------------------------------------
-- Step 2: Additive update to EXISTING public.office_settings table
-- ------------------------------------------------------------------------------
-- The table already exists in production with 1 row (id boolean PK = true).
-- Existing columns: id, office_name, timezone, opening_time, closing_time,
-- lunch_start, lunch_end, late_after, weekly_holiday, daily_summary_time,
-- admin_email, office_public_ip, created_at, updated_at.
-- We safely add missing Policy 2.0 fields with defaults, preserving all existing data.
ALTER TABLE public.office_settings
    ADD COLUMN IF NOT EXISTS policy_effective_date DATE NOT NULL DEFAULT '2026-11-14',
    ADD COLUMN IF NOT EXISTS earliest_check_in TIME NOT NULL DEFAULT '08:30:00',
    ADD COLUMN IF NOT EXISTS normal_check_in_deadline TIME NOT NULL DEFAULT '10:00:00',
    ADD COLUMN IF NOT EXISTS required_elapsed_hours NUMERIC(4,2) NOT NULL DEFAULT 7.00,
    ADD COLUMN IF NOT EXISTS lunch_duration_minutes INTEGER NOT NULL DEFAULT 60,
    ADD COLUMN IF NOT EXISTS net_working_hours_target NUMERIC(4,2) NOT NULL DEFAULT 6.00,
    ADD COLUMN IF NOT EXISTS half_day_policy TEXT NOT NULL DEFAULT 'deduct_half_day';

ALTER TABLE public.office_settings
    DROP CONSTRAINT IF EXISTS office_settings_half_day_policy_check;

ALTER TABLE public.office_settings
    ADD CONSTRAINT office_settings_half_day_policy_check
    CHECK (half_day_policy IN ('deduct_half_day', 'flag_only'));

-- Ensure RLS is enabled and preserve exact live production policies
ALTER TABLE public.office_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users view office settings" ON public.office_settings;
CREATE POLICY "Authenticated users view office settings"
    ON public.office_settings
    FOR SELECT
    TO authenticated
    USING (true);

DROP POLICY IF EXISTS "Admin updates office settings" ON public.office_settings;
CREATE POLICY "Admin updates office settings"
    ON public.office_settings
    FOR UPDATE
    TO authenticated
    USING ((SELECT public.is_admin() AS is_admin))
    WITH CHECK ((SELECT public.is_admin() AS is_admin));

-- Clean up any legacy policy naming variants if present
DROP POLICY IF EXISTS "Authenticated users can read office settings" ON public.office_settings;
DROP POLICY IF EXISTS "Admins can update office settings" ON public.office_settings;

-- ------------------------------------------------------------------------------
-- Step 3: Create attendance_regularizations table
-- ------------------------------------------------------------------------------
-- Audit Note: Foreign keys use ON DELETE RESTRICT to guarantee that no deletion
-- of attendance or employee records can destroy legal regularization history.
CREATE TABLE IF NOT EXISTS public.attendance_regularizations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    attendance_id UUID NOT NULL REFERENCES public.attendance(id) ON DELETE RESTRICT,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
    regularization_type TEXT NOT NULL CHECK (regularization_type IN ('late_check_in', 'early_departure')),
    reason TEXT NOT NULL CHECK (char_length(trim(reason)) >= 4),
    proposed_checkout_at TIMESTAMPTZ NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
    reviewed_by UUID NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
    reviewed_at TIMESTAMPTZ NULL,
    review_note TEXT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ------------------------------------------------------------------------------
-- Step 4: Performance and Concurrency Indexes
-- ------------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_attendance_regularizations_user_id
    ON public.attendance_regularizations (user_id);

CREATE INDEX IF NOT EXISTS idx_attendance_regularizations_attendance_id
    ON public.attendance_regularizations (attendance_id);

CREATE INDEX IF NOT EXISTS idx_attendance_regularizations_status
    ON public.attendance_regularizations (status);

CREATE INDEX IF NOT EXISTS idx_attendance_regularizations_created_at
    ON public.attendance_regularizations (created_at DESC);

-- Partial unique index: Guarantees at most one pending regularization per attendance session & type
CREATE UNIQUE INDEX IF NOT EXISTS idx_attendance_regularizations_pending_unique
    ON public.attendance_regularizations (attendance_id, regularization_type)
    WHERE (status = 'pending');

-- ------------------------------------------------------------------------------
-- Step 5: Database Trigger: Enforce Insert Data Integrity (Role-Aware)
-- ------------------------------------------------------------------------------
-- Prevents employee impersonation, validates attendance ownership, forces status to 'pending',
-- forces review fields to NULL, and generates timestamps strictly from database clock now().
CREATE OR REPLACE FUNCTION public.enforce_regularization_insert_rules()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_role TEXT := auth.role();
    v_attendance_user_id UUID;
BEGIN
    IF v_role = 'authenticated' THEN
        -- Client context: caller is an authenticated employee
        IF auth.uid() IS NULL THEN
            RAISE EXCEPTION 'Authentication required: Missing user session.';
        END IF;

        -- Strictly bind record ownership to the caller's auth identity
        NEW.user_id := auth.uid();
    ELSIF v_role = 'service_role' THEN
        -- Trusted Edge Function context: user_id must be explicitly provided
        IF NEW.user_id IS NULL THEN
            RAISE EXCEPTION 'Service role operation must provide a valid user_id.';
        END IF;
    ELSE
        RAISE EXCEPTION 'Access denied: Role "%" is not authorized to create regularization requests.', v_role;
    END IF;

    -- Validate that referenced attendance record exists and belongs to the specified employee
    SELECT user_id
    INTO v_attendance_user_id
    FROM public.attendance
    WHERE id = NEW.attendance_id;

    IF v_attendance_user_id IS NULL THEN
        RAISE EXCEPTION 'Referenced attendance record % does not exist.', NEW.attendance_id;
    END IF;

    IF v_attendance_user_id <> NEW.user_id THEN
        RAISE EXCEPTION 'Integrity violation: Attendance record % does not belong to employee %.', NEW.attendance_id, NEW.user_id;
    END IF;

    -- All newly created requests MUST start in pending status
    NEW.status := 'pending';

    -- Administrative audit fields MUST be NULL upon creation
    NEW.reviewed_by := NULL;
    NEW.reviewed_at := NULL;
    NEW.review_note := NULL;

    -- Always generate timestamps from the database server clock
    NEW.created_at := now();
    NEW.updated_at := now();

    -- Validate regularization type
    IF NEW.regularization_type NOT IN ('late_check_in', 'early_departure') THEN
        RAISE EXCEPTION 'Invalid regularization_type "%". Must be "late_check_in" or "early_departure".', NEW.regularization_type;
    END IF;

    -- Validate reason content
    IF char_length(trim(NEW.reason)) < 4 THEN
        RAISE EXCEPTION 'Regularization reason must be at least 4 characters long.';
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trigger_enforce_regularization_insert ON public.attendance_regularizations;
CREATE TRIGGER trigger_enforce_regularization_insert
    BEFORE INSERT ON public.attendance_regularizations
    FOR EACH ROW
    EXECUTE FUNCTION public.enforce_regularization_insert_rules();

-- ------------------------------------------------------------------------------
-- Step 6: Database Trigger: Enforce Review Workflow & Immutability (Role-Aware)
-- ------------------------------------------------------------------------------
-- Guarantees that:
--   1. Authenticated updates require an active administrator profile.
--   2. Service-role updates MUST provide an explicit active administrator UUID in reviewed_by.
--   3. Only pending requests can be reviewed.
--   4. Approved or rejected requests can NEVER be modified again.
--   5. Immutable submission fields cannot be altered (by admins or service role).
--   6. reviewed_by and reviewed_at are stamped from server context.
CREATE OR REPLACE FUNCTION public.enforce_regularization_review_rules()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_role TEXT := auth.role();
    v_is_admin BOOLEAN;
BEGIN
    IF v_role = 'authenticated' THEN
        -- Verify caller is an active administrator in public.profiles
        SELECT (role = 'admin' AND is_active = true)
        INTO v_is_admin
        FROM public.profiles
        WHERE id = auth.uid();

        IF v_is_admin IS NOT TRUE THEN
            RAISE EXCEPTION 'Access denied: Only active administrators can review attendance regularization requests.';
        END IF;

        -- Automatically stamp reviewer identity from authenticated session
        NEW.reviewed_by := auth.uid();
    ELSIF v_role = 'service_role' THEN
        -- Service-role backend execution: explicit reviewer UUID is MANDATORY
        IF NEW.reviewed_by IS NULL THEN
            RAISE EXCEPTION 'Integrity violation: Service-role review requires an explicit, non-null reviewer UUID in reviewed_by.';
        END IF;

        SELECT (role = 'admin' AND is_active = true)
        INTO v_is_admin
        FROM public.profiles
        WHERE id = NEW.reviewed_by;

        IF v_is_admin IS NOT TRUE THEN
            RAISE EXCEPTION 'Invalid reviewer: The specified reviewed_by UUID % does not belong to an active administrator.', NEW.reviewed_by;
        END IF;
    ELSE
        RAISE EXCEPTION 'Access denied: Role "%" is not authorized to update regularization requests.', v_role;
    END IF;

    -- Ensure reviewed_by is populated under all circumstances
    IF NEW.reviewed_by IS NULL THEN
        RAISE EXCEPTION 'Integrity violation: reviewed_by must not be null upon review.';
    END IF;

    -- Prevent modifying a request that has already been finalized
    IF OLD.status <> 'pending' THEN
        RAISE EXCEPTION 'Immutable record: Regularization request has already been finalized with status "%". No further modifications permitted.', OLD.status;
    END IF;

    -- Enforce valid decision transition
    IF NEW.status NOT IN ('approved', 'rejected') THEN
        RAISE EXCEPTION 'Invalid status transition: A pending regularization can only transition to "approved" or "rejected" (received: "%").', NEW.status;
    END IF;

    -- Guard against mutation of employee submission data (applies to ALL roles)
    IF NEW.id <> OLD.id OR
       NEW.attendance_id <> OLD.attendance_id OR
       NEW.user_id <> OLD.user_id OR
       NEW.regularization_type <> OLD.regularization_type OR
       NEW.reason <> OLD.reason OR
       NEW.proposed_checkout_at IS DISTINCT FROM OLD.proposed_checkout_at OR
       NEW.created_at <> OLD.created_at THEN
        RAISE EXCEPTION 'Integrity violation: Employee submission fields cannot be modified during administrative review.';
    END IF;

    -- Automatically record audit timestamps from trusted database clock
    NEW.reviewed_at := now();
    NEW.updated_at  := now();

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trigger_enforce_regularization_review ON public.attendance_regularizations;
CREATE TRIGGER trigger_enforce_regularization_review
    BEFORE UPDATE ON public.attendance_regularizations
    FOR EACH ROW
    EXECUTE FUNCTION public.enforce_regularization_review_rules();

-- ------------------------------------------------------------------------------
-- Step 7: Secure Review RPC Function (Stored Procedure)
-- ------------------------------------------------------------------------------
-- Dedicated atomic procedure for reviewing regularizations.
-- If called by authenticated admin, stamps auth.uid().
-- If called by service-role, requires explicit p_reviewer_id parameter.
CREATE OR REPLACE FUNCTION public.review_attendance_regularization(
    p_regularization_id UUID,
    p_decision TEXT,
    p_review_note TEXT DEFAULT NULL,
    p_reviewer_id UUID DEFAULT NULL
)
RETURNS public.attendance_regularizations
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_role TEXT := auth.role();
    v_reviewer_id UUID;
    v_is_admin BOOLEAN;
    v_updated_record public.attendance_regularizations%ROWTYPE;
BEGIN
    -- Determine and verify reviewer identity based on caller role
    IF v_role = 'authenticated' THEN
        v_reviewer_id := auth.uid();
        IF v_reviewer_id IS NULL THEN
            RAISE EXCEPTION 'Authentication required: User session is missing.';
        END IF;

        SELECT (role = 'admin' AND is_active = true)
        INTO v_is_admin
        FROM public.profiles
        WHERE id = v_reviewer_id;

        IF v_is_admin IS NOT TRUE THEN
            RAISE EXCEPTION 'Access denied: Only active administrators can review regularization requests.';
        END IF;
    ELSIF v_role = 'service_role' THEN
        IF p_reviewer_id IS NULL THEN
            RAISE EXCEPTION 'Integrity violation: Service-role review requires an explicit reviewer UUID in p_reviewer_id.';
        END IF;

        v_reviewer_id := p_reviewer_id;

        SELECT (role = 'admin' AND is_active = true)
        INTO v_is_admin
        FROM public.profiles
        WHERE id = v_reviewer_id;

        IF v_is_admin IS NOT TRUE THEN
            RAISE EXCEPTION 'Invalid reviewer: The specified reviewer UUID % does not belong to an active administrator.', v_reviewer_id;
        END IF;
    ELSE
        RAISE EXCEPTION 'Access denied: Role "%" is not authorized to review regularization requests.', v_role;
    END IF;

    -- Validate decision value
    IF p_decision NOT IN ('approved', 'rejected') THEN
        RAISE EXCEPTION 'Invalid review decision "%". Allowed decisions: approved, rejected.', p_decision;
    END IF;

    -- Execute update. trigger_enforce_regularization_review fires BEFORE UPDATE
    -- and enforces status = 'pending', field immutability, and server audit stamps.
    UPDATE public.attendance_regularizations
    SET
        status = p_decision,
        review_note = p_review_note,
        reviewed_by = v_reviewer_id
    WHERE id = p_regularization_id
      AND status = 'pending'
    RETURNING * INTO v_updated_record;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Regularization request % not found or has already been reviewed.', p_regularization_id;
    END IF;

    RETURN v_updated_record;
END;
$$;

-- Security hardening: Revoke default execution privileges from public and anon
REVOKE ALL ON FUNCTION public.review_attendance_regularization(UUID, TEXT, TEXT, UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.review_attendance_regularization(UUID, TEXT, TEXT, UUID) FROM anon;

-- Grant execution strictly to authenticated users (role check is enforced inside)
GRANT EXECUTE ON FUNCTION public.review_attendance_regularization(UUID, TEXT, TEXT, UUID) TO authenticated;

-- ------------------------------------------------------------------------------
-- Step 8: Enable Row Level Security (RLS) & Define Hardened Policies
-- ------------------------------------------------------------------------------
ALTER TABLE public.attendance_regularizations ENABLE ROW LEVEL SECURITY;

-- 8.1 Employees can view only their own regularization records
DROP POLICY IF EXISTS "Employees can view own regularizations" ON public.attendance_regularizations;
CREATE POLICY "Employees can view own regularizations"
    ON public.attendance_regularizations
    FOR SELECT
    TO authenticated
    USING (user_id = auth.uid());

-- 8.2 Active administrators can view all regularization records
DROP POLICY IF EXISTS "Admins can view all regularizations" ON public.attendance_regularizations;
CREATE POLICY "Admins can view all regularizations"
    ON public.attendance_regularizations
    FOR SELECT
    TO authenticated
    USING (public.is_admin());

-- 8.3 Employees can submit pending regularization for their own attendance
DROP POLICY IF EXISTS "Employees can insert pending regularization for own attendance" ON public.attendance_regularizations;
CREATE POLICY "Employees can insert pending regularization for own attendance"
    ON public.attendance_regularizations
    FOR INSERT
    TO authenticated
    WITH CHECK (
        user_id = auth.uid()
        AND status = 'pending'
        AND reviewed_by IS NULL
        AND reviewed_at IS NULL
        AND EXISTS (
            SELECT 1 FROM public.attendance
            WHERE attendance.id = attendance_id
              AND attendance.user_id = auth.uid()
        )
    );

-- 8.4 Active administrators can update only pending requests to approved/rejected
DROP POLICY IF EXISTS "Admins can review pending regularizations" ON public.attendance_regularizations;
CREATE POLICY "Admins can review pending regularizations"
    ON public.attendance_regularizations
    FOR UPDATE
    TO authenticated
    USING (
        status = 'pending'
        AND public.is_admin()
    )
    WITH CHECK (
        status IN ('approved', 'rejected')
        AND public.is_admin()
    );

-- 8.5 Disallow client DELETE operations to preserve immutable audit trail
-- (No DELETE policy defined; defaults to denying all deletes for client roles)
