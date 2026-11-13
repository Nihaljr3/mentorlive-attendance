import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import {
  extractClientIp,
  getCorsHeaders,
  getIstParts,
  isRecoveryJwt,
  jsonResponse,
  OfficeSettings,
  POLICY_DEFAULTS,
  timeStringToSeconds,
} from '../_shared/policy.ts';

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', {
      status: 200,
      headers: getCorsHeaders(req),
    });
  }

  if (req.method !== 'POST') {
    return jsonResponse(req, 405, {
      success: false,
      error: 'Method not allowed. Use POST.',
    });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse(req, 500, {
      success: false,
      error: 'Server Supabase configuration is incomplete.',
    });
  }

  const authHeader = req.headers.get('Authorization') ?? '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  const jwt = match?.[1]?.trim();

  if (!jwt) {
    return jsonResponse(req, 401, {
      success: false,
      error: 'Missing or invalid Authorization bearer token.',
    });
  }

  if (isRecoveryJwt(jwt)) {
    return jsonResponse(req, 403, {
      success: false,
      error: 'Password recovery sessions cannot record attendance.',
    });
  }

  const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  const { data: userData, error: userError } =
    await supabaseAdmin.auth.getUser(jwt);

  if (userError || !userData.user) {
    return jsonResponse(req, 401, {
      success: false,
      error: 'Invalid or expired authentication token.',
    });
  }

  const authenticatedUserId = userData.user.id;

  const { data: profile, error: profileError } = await supabaseAdmin
    .from('profiles')
    .select('id, is_active, role, full_name')
    .eq('id', authenticatedUserId)
    .maybeSingle();

  if (profileError || !profile) {
    return jsonResponse(req, 403, {
      success: false,
      error: 'Authenticated employee profile was not found.',
    });
  }

  if (profile.is_active !== true) {
    return jsonResponse(req, 403, {
      success: false,
      error: 'Inactive accounts cannot record attendance.',
    });
  }

  // Parse optional request body for regularization reason if late
  let requestedReason: string | null = null;
  try {
    const rawBody = await req.json();
    if (rawBody && typeof rawBody.reason === 'string') {
      requestedReason = rawBody.reason.trim();
    }
  } catch {
    // Empty body is valid for normal check-in
  }

  // Fetch office settings for policy configuration
  const { data: rawSettings } = await supabaseAdmin
    .from('office_settings')
    .select('*')
    .eq('id', true)
    .maybeSingle();

  const officeSettings: OfficeSettings = rawSettings || {};
  const policyEffectiveDate =
    officeSettings.policy_effective_date || POLICY_DEFAULTS.policy_effective_date;
  const earliestCheckIn =
    officeSettings.earliest_check_in || POLICY_DEFAULTS.earliest_check_in;
  const normalCheckInDeadline =
    officeSettings.normal_check_in_deadline ||
    POLICY_DEFAULTS.normal_check_in_deadline;
  const legacyLateAfter =
    officeSettings.late_after || POLICY_DEFAULTS.legacy_late_after;

  const serverNow = new Date();
  const ist = getIstParts(serverNow);
  const checkInIp = extractClientIp(req);
  const isPolicyV2 = ist.isoDate >= policyEffectiveDate;

  // Enforce Policy 2.0 Earliest Check-in Window
  if (isPolicyV2) {
    const earliestSeconds = timeStringToSeconds(earliestCheckIn);
    if (ist.totalSeconds < earliestSeconds) {
      return jsonResponse(req, 400, {
        success: false,
        error: `Check-in is not permitted before ${earliestCheckIn.slice(0, 5)} AM IST. Official working hours begin at ${earliestCheckIn.slice(0, 5)} AM.`,
        code: 'EARLY_CHECKIN_PROHIBITED',
      });
    }
  }

  // Determine arrival status according to active policy
  let arrivalIsLate = false;
  let requiresRegularization = false;

  if (isPolicyV2) {
    const normalDeadlineSeconds = timeStringToSeconds(normalCheckInDeadline);
    arrivalIsLate = ist.totalSeconds > normalDeadlineSeconds;
    requiresRegularization = arrivalIsLate;
  } else {
    // Historical attendance before 2026-11-14 retains original interpretation
    const legacyLateSeconds = timeStringToSeconds(legacyLateAfter);
    arrivalIsLate = ist.totalSeconds >= legacyLateSeconds;
    requiresRegularization = false;
  }

  // Prevent duplicate check-in for the same date
  const { data: existingRow, error: existingError } = await supabaseAdmin
    .from('attendance')
    .select('id')
    .eq('user_id', authenticatedUserId)
    .eq('attendance_date', ist.isoDate)
    .maybeSingle();

  if (existingError) {
    return jsonResponse(req, 500, {
      success: false,
      error: 'Failed to verify existing attendance status.',
    });
  }

  if (existingRow) {
    return jsonResponse(req, 409, {
      success: false,
      error: 'You have already checked in for today.',
    });
  }

  const nowIso = serverNow.toISOString();

  // Insert attendance record
  const { data: insertedRow, error: insertError } = await supabaseAdmin
    .from('attendance')
    .insert({
      user_id: authenticatedUserId,
      attendance_date: ist.isoDate,
      check_in_at: nowIso,
      check_out_at: null,
      status: 'incomplete',
      check_in_ip: checkInIp,
    })
    .select(
      'id, user_id, attendance_date, check_in_at, check_out_at, status, check_in_ip, check_out_ip, created_at, updated_at'
    )
    .single();

  if (insertError) {
    if (insertError.code === '23505') {
      return jsonResponse(req, 409, {
        success: false,
        error: 'You have already checked in for today.',
      });
    }
    return jsonResponse(req, 500, {
      success: false,
      error: insertError.message || 'Unable to record check-in.',
    });
  }

  // Auto-submit late regularization if reason was provided in check-in body
  let regularizationCreated = null;
  if (isPolicyV2 && arrivalIsLate && requestedReason && requestedReason.length >= 4) {
    const { data: regData, error: regError } = await supabaseAdmin
      .from('attendance_regularizations')
      .insert({
        attendance_id: insertedRow.id,
        user_id: authenticatedUserId,
        regularization_type: 'late_check_in',
        reason: requestedReason,
        status: 'pending',
      })
      .select('*')
      .single();

    if (!regError && regData) {
      regularizationCreated = regData;

      // Preserve audit log
      await supabaseAdmin.from('audit_logs').insert({
        actor_id: authenticatedUserId,
        target_user_id: authenticatedUserId,
        action: 'regularization_submitted',
        entity_type: 'attendance_regularization',
        entity_id: regData.id,
        reason: requestedReason,
        new_values: {
          attendance_id: insertedRow.id,
          regularization_type: 'late_check_in',
          status: 'pending',
          reason: requestedReason,
        },
      });
    }
  }

  return jsonResponse(req, 201, {
    success: true,
    attendance: insertedRow,
    arrival_status: arrivalIsLate ? 'late' : 'present',
    requires_regularization: requiresRegularization,
    regularization: regularizationCreated,
    message:
      isPolicyV2 && arrivalIsLate
        ? 'Check-in recorded. Arrival is after 10:00 AM IST; late check-in regularization is required.'
        : 'Check-in recorded successfully.',
  });
});
