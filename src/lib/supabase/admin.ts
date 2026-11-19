import "server-only";
import { createClient } from "@supabase/supabase-js";
import { publicEnv } from "@/lib/env";
import { serverEnv } from "@/lib/env.server";

// SERVICE ROLE client: bypasses RLS. Server only.
// Use only inside API routes / server actions AFTER checking the caller's
// identity and role, and only for tasks RLS cannot do (e.g. creating auth users).
export function createAdminClient() {
  return createClient(
    publicEnv().NEXT_PUBLIC_SUPABASE_URL,
    serverEnv().SUPABASE_SERVICE_ROLE_KEY,
    {
      auth: { autoRefreshToken: false, persistSession: false },
    },
  );
}
