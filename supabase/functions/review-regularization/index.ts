import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import {
  getCorsHeaders,
  isRecoveryJwt,
  jsonResponse,
  OfficeSettings,
  POLICY_DEFAULTS,
} from '../_shared/policy.ts';

interface ReviewRequestBody {
  regularization_id?: string;
  decision?: string;
  review_note?: string;
}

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
      error: 'Password recovery sessions cannot perform administrative reviews.',
    });
  }

  const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  // Verify caller identity via Supabase Auth
  const { data: userData, error: userError } =
    await supabaseAdmin.auth.getUser(jwt);

  if (userError || !userData.user) {
    return jsonResponse(req, 401, {
      success: false,
      error: 'Invalid or expired authentication token.',
    });
  }

  const adminUserId = userData.user.id;

  // Enforce Administrator Authorization server-side:
  // Admin alone approves or rejects regularization requests.
  const { data: adminProfile, error: profileError } = await supabaseAdmin
    .from('profiles')
    .select('id, role, is_active, full_name')
    .eq('id', adminUserId)
    .maybeSingle();

  if (profileError || !adminProfile) {
    return jsonResponse(req, 403, {
      success: false,
      error: 'Administrator profile was not found.',
    });
  }

  if (adminProfile.is_active !== true) {
    return jsonResponse(req, 403, {
      success: false,
      error: 'Inactive administrative accounts cannot review regularizations.',
    });
  }

  if (adminProfile.role !== 'admin') {
    return jsonResponse(req, 403, {
      success: false,
      error: 'Access denied: Only active administrators can review regularization requests.',
    });
  }

  // Parse and validate request body
  let body: ReviewRequestBody;
  try {
    body = (await req.json()) as ReviewRequestBody;
  } catch {
    return jsonResponse(req, 400, {
      success: false,
      error: 'Invalid JSON request body.',
    });
  }

  const { regularization_id, decision, review_note } = body;

  if (!regularization_id || typeof regularization_id !== 'string') {
    return jsonResponse(req, 400, {
      success: false,
      error: 'Field "regularization_id" is required and must be a valid UUID.',
    });
  }

  if (decision !== 'approved' && decision !== 'rejected') {
    return jsonResponse(req, 400, {
      success: false,
      error: 'Field "decision" must be either "approved" or "rejected".',
    });
  }

  // Fetch pending regularization record
  const { data: currentReg, error: regError } = await supabaseAdmin
    .from('attendance_regularizations')
    .select('*')
    .eq('id', regularization_id)
    .maybeSingle();

  if (regError) {
    return jsonResponse(req, 500, {
      success: false,
      error: 'Failed to retrieve regularization request.',
    });
  }

  if (!currentReg) {
    return jsonResponse(req, 404, {
      success: false,
      error: 'Regularization request not found.',
    });
  }

  if (currentReg.status !== 'pending') {
    return jsonResponse(req, 409, {
      success: false,
      error: `This regularization request has already been finalized with status "${currentReg.status}".`,
    });
  }

  // Execute review through the hardened database RPC function:
  // review_attendance_regularization(p_regularization_id, p_decision, p_review_note, p_reviewer_id)
  // Reviewer ID is strictly derived from the authenticated administrator session.
  const { data: updatedReg, error: rpcError } = await supabaseAdmin.rpc(
    'review_attendance_regularization',
    {
      p_regularization_id: regularization_id,
      p_decision: decision,
      p_review_note: review_note || null,
      p_reviewer_id: adminUserId,
    }
  );

  if (rpcError) {
    return jsonResponse(req, 500, {
      success: false,
      error: rpcError.message || 'Database review operation failed.',
    });
  }

  // Retrieve office settings for policy enforcement
  const { data: rawSettings } = await supabaseAdmin
    .from('office_settings')
    .select('*')
    .eq('id', true)
    .maybeSingle();

  const officeSettings: OfficeSettings = rawSettings || {};
  const halfDayPolicy =
    officeSettings.half_day_policy || POLICY_DEFAULTS.half_day_policy;

  // Retrieve associated attendance record to update status accordingly
  const { data: attendanceRecord } = await supabaseAdmin
    .from('attendance')
    .select('id, user_id, status, check_in_at, check_out_at, attendance_date')
    .eq('id', currentReg.attendance_id)
    .maybeSingle();

  let finalAttendanceStatus = attendanceRecord?.status || 'incomplete';

  if (attendanceRecord) {
    // Fetch all regularizations for this attendance record to evaluate combined state
    const { data: allRegs } = await supabaseAdmin
      .from('attendance_regularizations')
      .select('*')
      .eq('attendance_id', attendanceRecord.id);

    const regList = Array.isArray(allRegs) ? allRegs : [];
    // Include this newly reviewed request status
    const lateReg =
      currentReg.regularization_type === 'late_check_in'
        ? { ...currentReg, status: decision }
        : regList.find((r) => r.regularization_type === 'late_check_in');

    const earlyReg =
      currentReg.regularization_type === 'early_departure'
        ? { ...currentReg, status: decision }
        : regList.find((r) => r.regularization_type === 'early_departure');

    const lateApproved = lateReg?.status === 'approved';
    const earlyApproved = earlyReg?.status === 'approved';
    const earlyRejected = earlyReg?.status === 'rejected';

    if (currentReg.regularization_type === 'early_departure') {
      if (decision === 'approved') {
        // "Approved early departure allows checkout at the approved time."
        // If check-in was late and not regularized -> late, else present
        finalAttendanceStatus = lateReg && !lateApproved ? 'late' : 'present';
      } else {
        // "Rejected regularization follows the configured half_day_policy."
        finalAttendanceStatus =
          halfDayPolicy === 'deduct_half_day' ? 'half_day' : 'late';
      }
    } else if (currentReg.regularization_type === 'late_check_in') {
      if (decision === 'approved') {
        // Late arrival approved: check if early checkout was also an issue
        if (earlyRejected) {
          finalAttendanceStatus =
            halfDayPolicy === 'deduct_half_day' ? 'half_day' : 'late';
        } else if (attendanceRecord.status === 'half_day' && !earlyApproved) {
          finalAttendanceStatus = 'half_day';
        } else {
          finalAttendanceStatus = 'present';
        }
      } else {
        // Late arrival rejected: stays late (or half_day if early checkout rejected)
        if (earlyRejected || attendanceRecord.status === 'half_day') {
          finalAttendanceStatus =
            halfDayPolicy === 'deduct_half_day' ? 'half_day' : 'late';
        } else {
          finalAttendanceStatus = 'late';
        }
      }
    }

    // Update attendance record status if it has changed
    if (finalAttendanceStatus !== attendanceRecord.status) {
      await supabaseAdmin
        .from('attendance')
        .update({
          status: finalAttendanceStatus,
          updated_at: new Date().toISOString(),
        })
        .eq('id', attendanceRecord.id);
    }
  }

  // Preserve immutable audit trail
  await supabaseAdmin.from('audit_logs').insert({
    actor_id: adminUserId,
    target_user_id: currentReg.user_id,
    action: decision === 'approved' ? 'regularization_approved' : 'regularization_rejected',
    entity_type: 'attendance_regularization',
    entity_id: regularization_id,
    reason: review_note || null,
    old_values: {
      status: 'pending',
      reviewed_by: null,
      reviewed_at: null,
      attendance_status: attendanceRecord?.status,
    },
    new_values: {
      status: decision,
      reviewed_by: adminUserId,
      reviewed_at: new Date().toISOString(),
      review_note: review_note || null,
      attendance_status: finalAttendanceStatus,
    },
  });

  return jsonResponse(req, 200, {
    success: true,
    regularization: updatedReg,
    attendance_status: finalAttendanceStatus,
    message: `Regularization request has been successfully ${decision}.`,
  });
});

