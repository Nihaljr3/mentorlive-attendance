// Create a user and print a one-time setup link.
// Used to create the FIRST admin, and test users on staging.
// After step 4, admins create employees from the app instead.
//
//   node --env-file=.env.local scripts/create-user.mts --role admin --name "HR Name" [--email hr@example.com]
//   roles: admin | backup_admin | employee
//
// Refuses to run against production unless --production is given.
// The setup link is printed once; it is never stored (only its hash is).

import { createHash, randomBytes, randomUUID } from "node:crypto";
import { parseArgs } from "node:util";
import { createClient } from "@supabase/supabase-js";

const INTERNAL_EMAIL_DOMAIN = "staff.mentorlive.in";
const ROLES = ["admin", "backup_admin", "employee"];

function fail(message: string): never {
  console.error(`\nError: ${message}\n`);
  process.exit(1);
}

const { values } = parseArgs({
  options: {
    role: { type: "string" },
    name: { type: "string" },
    email: { type: "string" },
    production: { type: "boolean", default: false },
  },
});

const role = values.role ?? "";
const name = (values.name ?? "").trim();
const email = values.email?.trim() || null;

if (!ROLES.includes(role)) fail(`--role must be one of: ${ROLES.join(", ")}`);
if (name.length < 1 || name.length > 120) fail("--name is required (1-120 characters)");
if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) fail("--email does not look like an email address");

const appEnv = process.env.APP_ENV ?? "staging";
if (appEnv === "production" && !values.production) {
  fail("APP_ENV is production. Re-run with --production if you really mean it.");
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
if (!url || !serviceKey) fail("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set (use --env-file=.env.local)");

const admin = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });

// 1. Login account with a temporary hidden email (the code is not known yet).
const { data: created, error: createErr } = await admin.auth.admin.createUser({
  email: `pending-${randomUUID()}@${INTERNAL_EMAIL_DOMAIN}`,
  email_confirm: true,
});
if (createErr || !created.user) fail(`could not create login: ${createErr?.message}`);
const userId = created.user.id;

// 2. Profile + role; the database assigns the code.
const { data: code, error: provErr } = await admin.rpc("provision_profile", {
  p_user_id: userId,
  p_role_key: role,
  p_full_name: name,
  p_contact_email: email,
});
if (provErr || typeof code !== "string") {
  await admin.auth.admin.deleteUser(userId);
  fail(`could not create profile: ${provErr?.message}`);
}

// 3. Final hidden email from the code.
const { error: emailErr } = await admin.auth.admin.updateUserById(userId, {
  email: `${code.toLowerCase()}@${INTERNAL_EMAIL_DOMAIN}`,
  email_confirm: true,
});
if (emailErr) fail(`profile ${code} created but login email not set: ${emailErr.message}`);

// 4. One-time setup link.
const token = randomBytes(32).toString("base64url");
const tokenHash = createHash("sha256").update(token, "utf8").digest("hex");
const { data: expiresAt, error: tokenErr } = await admin.rpc("setup_token_issue", {
  p_user_id: userId,
  p_token_hash: tokenHash,
  p_created_by: null,
});
if (tokenErr) fail(`user ${code} created but setup link failed: ${tokenErr.message}`);

const expires = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  dateStyle: "medium",
  timeStyle: "short",
}).format(new Date(expiresAt as string));

console.log(`
Created ${role} on ${appEnv}
  Name : ${name}
  Code : ${code}

One-time setup link (valid until ${expires} IST, works once):
  ${appUrl}/setup?token=${token}
`);
