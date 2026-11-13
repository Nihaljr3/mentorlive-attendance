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

  // Parse optional request body for early checkout regularization reason
  let requestedReason: string | null = null;
  try {
    const rawBody = await req.json();
    if (rawBody && typeof rawBody.reason === 'string') {
      requestedReason = rawBody.reason.trim();
    }
  } catch {
    // Empty body is valid for normal check-out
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
  const normalCheckInDeadline =
    officeSettings.normal_check_in_deadline ||
    POLICY_DEFAULTS.normal_check_in_deadline;
  const requiredElapsedHours =
    Number(officeSettings.required_elapsed_hours) ||
    POLICY_DEFAULTS.required_elapsed_hours;
  const halfDayPolicy =
    officeSettings.half_day_policy || POLICY_DEFAULTS.half_day_policy;
  const legacyLateAfter =
    officeSettings.late_after || POLICY_DEFAULTS.legacy_late_after;

  const serverNow = new Date();
  const ist = getIstParts(serverNow);
  const checkOutIp = extractClientIp(req);

  // Retrieve today's existing attendance record
  const { data: existingRow, error: existingError } = await supabaseAdmin
    .from('attendance')
    .select('id, user_id, attendance_date, check_in_at, check_out_at, status')
    .eq('user_id', authenticatedUserId)
    .eq('attendance_date', ist.isoDate)
    .maybeSingle();

  if (existingError) {
    return jsonResponse(req, 500, {
      success: false,
      error: 'Failed to retrieve today attendance record.',
    });
  }

  if (!existingRow || !existingRow.check_in_at) {
    return jsonResponse(req, 400, {
      success: false,
      error: 'No check-in record found for today. Please check in first.',
    });
  }

  if (existingRow.check_out_at !== null) {
    return jsonResponse(req, 409, {
      success: false,
      error: 'You have already checked out for today.',
    });
  }

  const checkInDate = new Date(existingRow.check_in_at as string);
  if (Number.isNaN(checkInDate.getTime())) {
    return jsonResponse(req, 500, {
      success: false,
      error: 'Stored check-in timestamp is invalid.',
    });
  }

  let checkOutDate = serverNow;
  if (checkOutDate.getTime() < checkInDate.getTime()) {
    return jsonResponse(req, 400, {
      success: false,
      error: 'Check-out timestamp cannot precede check-in timestamp.',
    });
  }
  if (checkOutDate.getTime() === checkInDate.getTime()) {
    checkOutDate = new Date(checkInDate.getTime() + 1000);
  }

  // Calculate elapsed duration:
  // Policy rule: Required elapsed duration is 7 hours from check-in to checkout.
  // The 60-minute lunch is already included in those 7 hours. Do not subtract lunch again.
  const elapsedMs = checkOutDate.getTime() - checkInDate.getTime();
  const elapsedSeconds = Math.max(0, elapsedMs / 1000);
  const requiredElapsedSeconds = requiredElapsedHours * 3600; // 7 * 3600 = 25,200 seconds
  const isEarlyCheckout = elapsedSeconds < requiredElapsedSeconds;

  const isPolicyV2 = existingRow.attendance_date >= policyEffectiveDate;
  const checkInIst = getIstParts(checkInDate);

  let finalStatus: 'present' | 'late' | 'half_day' = 'present';
  let earlyDepartureRegularized = false;
  let earlyDeparturePending = false;
  let createdRegularization = null;

  if (isPolicyV2) {
    // Check-in punctuality check (10:00:00 IST deadline)
    const normalDeadlineSeconds = timeStringToSeconds(normalCheckInDeadline);
    const wasLateCheckIn = checkInIst.totalSeconds > normalDeadlineSeconds;

    // Fetch any regularizations associated with this attendance session
    const { data: regularizations } = await supabaseAdmin
      .from('attendance_regularizations')
      .select('*')
      .eq('attendance_id', existingRow.id);

    const regList = Array.isArray(regularizations) ? regularizations : [];
    const lateReg = regList.find((r) => r.regularization_type === 'late_check_in');
    const earlyReg = regList.find(
      (r) => r.regularization_type === 'early_departure'
    );

    const lateRegApproved = lateReg?.status === 'approved';
    const earlyRegApproved = earlyReg?.status === 'approved';
    earlyDeparturePending = earlyReg?.status === 'pending';

    // Handle Early Checkout
    if (isEarlyCheckout) {
      if (earlyRegApproved) {
        // "Approved early departure allows checkout at the approved time."
        earlyDepartureRegularized = true;
      } else if (earlyReg?.status === 'rejected') {
        // "Rejected regularization follows the configured half_day_policy."
        earlyDepartureRegularized = false;
      } else {
        // No approved regularization yet. If reason is provided in body, auto-create request.
        if (requestedReason && requestedReason.length >= 4 && !earlyDeparturePending) {
          const { data: newEarlyReg, error: earlyError } = await supabaseAdmin
            .from('attendance_regularizations')
            .insert({
              attendance_id: existingRow.id,
              user_id: authenticatedUserId,
              regularization_type: 'early_departure',
              reason: requestedReason,
              proposed_checkout_at: checkOutDate.toISOString(),
              status: 'pending',
            })
            .select('*')
            .single();

          if (!earlyError && newEarlyReg) {
            createdRegularization = newEarlyReg;
            earlyDeparturePending = true;

            await supabaseAdmin.from('audit_logs').insert({
              actor_id: authenticatedUserId,
              target_user_id: authenticatedUserId,
              action: 'regularization_submitted',
              entity_type: 'attendance_regularization',
              entity_id: newEarlyReg.id,
              reason: requestedReason,
              new_values: {
                attendance_id: existingRow.id,
                regularization_type: 'early_departure',
                status: 'pending',
                reason: requestedReason,
              },
            });
          }
        }
      }
    }

    // Determine final status
    if (isEarlyCheckout && !earlyDepartureRegularized) {
      // Early checkout without approved regularization follows half_day_policy
      if (halfDayPolicy === 'deduct_half_day') {
        finalStatus = 'half_day';
      } else {
        finalStatus = wasLateCheckIn && !lateRegApproved ? 'late' : 'present';
      }
    } else {
      // Full 7 hours elapsed OR early departure was approved
      if (wasLateCheckIn && !lateRegApproved) {
        finalStatus = 'late';
      } else {
        finalStatus = 'present';
      }
    }
  } else {
    // Historical attendance before 2026-11-14 retains original interpretation
    const legacyLateSeconds = timeStringToSeconds(legacyLateAfter);
    finalStatus =
      checkInIst.totalSeconds >= legacyLateSeconds ? 'late' : 'present';
  }

  const checkOutIso = checkOutDate.toISOString();

  // Update attendance record with checkout timestamp and final status
  const { data: updatedRow, error: updateError } = await supabaseAdmin
    .from('attendance')
    .update({
      check_out_at: checkOutIso,
      status: finalStatus,
      check_out_ip: checkOutIp,
      updated_at: checkOutIso,
    })
    .eq('id', existingRow.id)
    .eq('user_id', authenticatedUserId)
    .is('check_out_at', null)
    .select(
      'id, user_id, attendance_date, check_in_at, check_out_at, status, check_in_ip, check_out_ip, created_at, updated_at'
    )
    .maybeSingle();

  if (updateError) {
    return jsonResponse(req, 500, {
      success: false,
      error: updateError.message || 'Unable to record check-out.',
    });
  }

  if (!updatedRow) {
    return jsonResponse(req, 409, {
      success: false,
      error: 'You have already checked out for today.',
    });
  }

  const elapsedHoursDecimal = (elapsedSeconds / 3600).toFixed(2);

  return jsonResponse(req, 200, {
    success: true,
    attendance: updatedRow,
    elapsed_hours: Number(elapsedHoursDecimal),
    required_hours: requiredElapsedHours,
    is_early_checkout: isEarlyCheckout,
    requires_regularization: isPolicyV2 && isEarlyCheckout && !earlyDepartureRegularized,
    regularization: createdRegularization,
    message:
      isPolicyV2 && isEarlyCheckout && !earlyDepartureRegularized
        ? `Checked out after ${elapsedHoursDecimal} hrs (required: ${requiredElapsedHours} hrs). Early departure recorded; regularization is required.`
        : 'Check-out recorded successfully.',
  });
});
