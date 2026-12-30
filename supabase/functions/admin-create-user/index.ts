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
    if (callerProfile?.role !== "admin" || !callerProfile.verification_company_id || (caller.email || "").toLowerCase() === "bijupalacc@gmail.com") return json({ error: "Only an active Verification Company Admin can create tenant accounts." }, 403);

    let body: Record<string, unknown>;
    try {
      body = await req.json();
    } catch {
      return json({ error: "Invalid request body. Please submit the account form again." }, 400);
    }

    const full_name = String(body.full_name || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const role = String(body.role || "").trim().toLowerCase();
    const company_code = String(body.company_code || "").trim();

    if (!full_name || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 6) {
      return json({ error: "Enter a name, a valid email address, and a password of at least 6 characters." }, 400);
    }
    if (!["company", "supervisor", "verifier"].includes(role)) {
      return json({ error: "Invalid account role." }, 400);
    }

    let company_name: string | null = null;
    if (role === "company") {
      if (!company_code) return json({ error: "Company pass/code is required." }, 400);
      const { data: company, error: companyError } = await adminClient
        .from("company_codes").select("company_name").eq("code", company_code).eq("active", true).eq("verification_company_id", callerProfile.verification_company_id).maybeSingle();
      if (companyError) return json({ error: "Could not validate company pass/code: " + companyError.message }, 500);
      if (!company) return json({ error: "Company pass/code is invalid or inactive." }, 400);
      company_name = company.company_name;
    }

    const { data: created, error: createError } = await adminClient.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: {
        full_name,
        // The database signup trigger supports company and verifier as initial roles.
        // The exact Admin-selected role is written to profiles immediately below.
        requested_role: role === "company" ? "company" : "verifier",
        company_code: role === "company" ? company_code : "",
        verification_company_id: callerProfile.verification_company_id,
      },
    });
    if (createError || !created.user) {
      return json({ error: createError?.message || "Could not create account." }, 400);
    }

    const profileRow: Record<string, unknown> = {
      id: created.user.id,
      full_name,
      email,
      role,
      verification_company_id: callerProfile.verification_company_id,
    };
    if (company_name) profileRow.company_name = company_name;

    // Upsert ensures a profile is created even if the auth.users trigger is absent.
    const { error: profileError } = await adminClient
      .from("profiles").upsert(profileRow, { onConflict: "id" });

    if (profileError) {
      const { error: cleanupError } = await adminClient.auth.admin.deleteUser(created.user.id);
      const cleanupNote = cleanupError ? " The new Auth user could not be removed automatically; delete it from Authentication > Users." : "";
      return json({ error: "Account profile setup failed: " + profileError.message + cleanupNote }, 500);
    }

    return json({
      success: true,
      message: "Account created successfully.",
      user: { id: created.user.id, email, full_name, role },
    });
  } catch (error) {
    console.error("admin-create-user error:", error);
    return json({ error: error instanceof Error ? error.message : "Unexpected server error." }, 500);
  }
});
