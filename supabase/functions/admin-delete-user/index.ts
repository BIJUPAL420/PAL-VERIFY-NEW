import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-api-version, x-supabase-client-platform, x-supabase-client, x-supabase-client-version",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Max-Age": "86400",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

const MAIN_ADMIN_EMAIL = "bijupalacc@gmail.com";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { status: 200, headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) return json({ error: "Please sign in again." }, 401);

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !anonKey || !serviceKey) {
      return json({ error: "Supabase server configuration is incomplete. Check the function secrets." }, 500);
    }

    const callerClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: { user: caller }, error: authError } = await callerClient.auth.getUser();
    if (authError || !caller) return json({ error: "Your login session is invalid. Please sign in again." }, 401);

    const adminClient = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: callerProfile, error: roleError } = await adminClient
      .from("profiles").select("role,verification_company_id").eq("id", caller.id).maybeSingle();
    if (roleError) return json({ error: "Could not verify Admin permissions: " + roleError.message }, 500);
    if (callerProfile?.role !== "admin" || !callerProfile.verification_company_id || (caller.email || "").toLowerCase() === MAIN_ADMIN_EMAIL) return json({ error: "Only a Verification Company Admin can delete accounts in their own company." }, 403);

    let body: Record<string, unknown>;
    try {
      body = await req.json();
    } catch {
      return json({ error: "Invalid request body." }, 400);
    }

    const userId = String(body.user_id || "").trim();
    if (!userId) return json({ error: "User ID is required." }, 400);
    if (userId === caller.id) return json({ error: "You cannot delete your own signed-in account." }, 403);

    const { data: target, error: targetError } = await adminClient.auth.admin.getUserById(userId);
    if (targetError || !target.user) return json({ error: "The selected account was not found." }, 404);
    if ((target.user.email || "").toLowerCase() === MAIN_ADMIN_EMAIL) {
      return json({ error: "The Main Admin account is permanently protected." }, 403);
    }

    const { data: targetProfile, error: targetProfileError } = await adminClient
      .from("profiles").select("verification_company_id").eq("id", userId).maybeSingle();
    if (targetProfileError) return json({ error: "Could not verify the selected account's Verification Company: " + targetProfileError.message }, 500);
    if (!targetProfile || targetProfile.verification_company_id !== callerProfile.verification_company_id) {
      return json({ error: "You can only delete accounts belonging to your own Verification Company." }, 403);
    }

    // Remove dependent records first because the schema intentionally keeps
    // case and attendance history foreign keys restrictive.
    const { error: attendanceError } = await adminClient.from("attendance").delete().eq("user_id", userId);
    if (attendanceError) return json({ error: "Could not remove attendance records: " + attendanceError.message }, 500);

    const { error: caseCleanupError } = await adminClient.from("cases")
      .update({ supervisor_id: null, verifier_id: null, assigned_to: null })
      .or("supervisor_id.eq." + userId + ",verifier_id.eq." + userId + ",assigned_to.eq." + userId);
    if (caseCleanupError) return json({ error: "Could not clear case assignments: " + caseCleanupError.message }, 500);

    const { error: ownedCasesError } = await adminClient.from("cases").delete().eq("created_by", userId);
    if (ownedCasesError) return json({ error: "Could not remove cases created by this account: " + ownedCasesError.message }, 500);

    const { error: deleteError } = await adminClient.auth.admin.deleteUser(userId);
    if (deleteError) return json({ error: "Could not delete the account: " + deleteError.message }, 500);

    return json({ success: true, message: "Account deleted successfully." });
  } catch (error) {
    console.error("admin-delete-user error:", error);
    return json({ error: error instanceof Error ? error.message : "Unexpected server error." }, 500);
  }
});
