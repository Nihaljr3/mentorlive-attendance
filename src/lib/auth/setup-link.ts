import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { publicEnv } from "@/lib/env";

/** SHA-256 of the token. Only the hash is stored in the database. */
export function hashSetupToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

/**
 * Create a one-time setup link for a user (cancels any older unused link).
 * Call only after checking the caller is an admin.
 * Returns the link to email to the user (step 4). Never log it.
 */
export async function createSetupLink(userId: string, createdBy: string | null) {
  const token = randomBytes(32).toString("base64url"); // 43 characters
  const admin = createAdminClient();

  const { data: expiresAt, error } = await admin.rpc("setup_token_issue", {
    p_user_id: userId,
    p_token_hash: hashSetupToken(token),
    p_created_by: createdBy,
  });
  if (error) throw new Error(`Could not create setup link: ${error.message}`);

  const base = publicEnv().NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  return { url: `${base}/setup?token=${token}`, expiresAt: expiresAt as string };
}
