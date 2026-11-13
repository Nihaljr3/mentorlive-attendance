import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import {
  getCorsHeaders,
  isRecoveryJwt,
  jsonResponse,
} from '../_shared/policy.ts';

interface RegularizationRequestBody {
  attendance_id?: string;
  regularization_type?: string;
  reason?: string;
  proposed_checkout_at?: string;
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
      error: 'Password recovery sessions cannot submit regularizations.',
    });
  }

  const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  // Server-side authentication
  const { data: userData, error: userError } =
    await supabaseAdmin.auth.getUser(jwt);

  if (userError || !userData.user) {
    return jsonResponse(req, 401, {
      success: false,
      error: 'Invalid or expired authentication token.',
    });
  }

  const authenticatedUserId = userData.user.id;

  // Verify employee profile status
  const { data: profile, error: profileError } = await supabaseAdmin
    .from('profiles')
    .select('id, is_active, role')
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
      error: 'Inactive accounts cannot submit regularizations.',
    });
  }

  // Parse and validate request body
  let body: RegularizationRequestBody;
  try {
    body = (await req.json()) as RegularizationRequestBody;
  } catch {
    return jsonResponse(req, 400, {
      success: false,
      error: 'Invalid JSON request body.',
    });
  }

  const { attendance_id, regularization_type, reason, proposed_checkout_at } = body;

  if (!attendance_id || typeof attendance_id !== 'string') {
    return jsonResponse(req, 400, {
      success: false,
      error: 'Field "attendance_id" is required and must be a valid UUID.',
    });
  }

  if (
    regularization_type !== 'late_check_in' &&
    regularization_type !== 'early_departure'
  ) {
    return jsonResponse(req, 400, {
      success: false,
      error: 'Field "regularization_type" must be either "late_check_in" or "early_departure".',
    });
  }

  const trimmedReason = typeof reason === 'string' ? reason.trim() : '';
  if (trimmedReason.length < 4) {
    return jsonResponse(req, 400, {
      success: false,
      error: 'A valid reason of at least 4 characters is required.',
    });
  }

  // Server-side attendance ownership validation:
  // Never trust client-supplied user IDs; verify against database row.
  const { data: attendanceRow, error: attendanceError } = await supabaseAdmin
    .from('attendance')
    .select('id, user_id, attendance_date, status, check_in_at, check_out_at')
    .eq('id', attendance_id)
    .maybeSingle();

  if (attendanceError) {
    return jsonResponse(req, 500, {
      success: false,
      error: 'Failed to verify attendance record.',
    });
  }

  if (!attendanceRow) {
    return jsonResponse(req, 404, {
      success: false,
      error: 'Attendance record not found.',
    });
  }

  if (attendanceRow.user_id !== authenticatedUserId) {
    return jsonResponse(req, 403, {
      success: false,
      error: 'Access denied: You do not own this attendance record.',
    });
  }

  // Prevent duplicate pending regularization requests for same session & type
  const { data: existingPending, error: pendingError } = await supabaseAdmin
    .from('attendance_regularizations')
    .select('id, status')
    .eq('attendance_id', attendance_id)
    .eq('regularization_type', regularization_type)
    .eq('status', 'pending')
    .maybeSingle();

  if (pendingError) {
    return jsonResponse(req, 500, {
      success: false,
      error: 'Failed to verify existing regularization status.',
    });
  }

  if (existingPending) {
    return jsonResponse(req, 409, {
      success: false,
      error: `A pending ${regularization_type.replace(/_/g, ' ')} request already exists for this attendance session.`,
    });
  }

  // Insert regularization request (Database trigger enforces server-side validation)
  const { data: insertedReg, error: insertError } = await supabaseAdmin
    .from('attendance_regularizations')
    .insert({
      attendance_id,
      user_id: authenticatedUserId, // Server-derived identity
      regularization_type,
      reason: trimmedReason,
      proposed_checkout_at: proposed_checkout_at || null,
      status: 'pending',
    })
    .select('*')
    .single();

  if (insertError) {
    if (insertError.code === '23505') {
      return jsonResponse(req, 409, {
        success: false,
        error: `A pending ${regularization_type.replace(/_/g, ' ')} request already exists for this session.`,
      });
    }
    return jsonResponse(req, 500, {
      success: false,
      error: insertError.message || 'Unable to submit regularization request.',
    });
  }

  // Preserve immutable audit history
  await supabaseAdmin.from('audit_logs').insert({
    actor_id: authenticatedUserId,
    target_user_id: authenticatedUserId,
    action: 'regularization_submitted',
    entity_type: 'attendance_regularization',
    entity_id: insertedReg.id,
    reason: trimmedReason,
    new_values: {
      attendance_id,
      regularization_type,
      reason: trimmedReason,
      status: 'pending',
      proposed_checkout_at: proposed_checkout_at || null,
    },
  });

  return jsonResponse(req, 201, {
    success: true,
    regularization: insertedReg,
    message: 'Attendance regularization request submitted successfully and is pending administrator review.',
  });
});

