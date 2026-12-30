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

function slugify(value: string) {
  return value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { status: 200, headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  let tenantId: string | null = null;
  let userId: string | null = null;

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) return json({ error: "Please sign in as Super Admin." }, 401);

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !anonKey || !serviceKey) {
      return json({ error: "Supabase server configuration is incomplete." }, 500);
    }

    const callerClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: { user: caller }, error: authError } = await callerClient.auth.getUser();
    if (authError || !caller) return json({ error: "Your login session is invalid." }, 401);
    if ((caller.email || "").toLowerCase() !== "bijupalacc@gmail.com") {
      return json({ error: "Only the PAL Verify Super Admin can create Verification Companies." }, 403);
    }

    const admin = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: callerProfile, error: profileCheckError } = await admin
      .from("profiles").select("role").eq("id", caller.id).maybeSingle();
    if (profileCheckError) return json({ error: "Could not verify Super Admin profile." }, 500);
    if (callerProfile?.role !== "admin") return json({ error: "Super Admin profile is not active." }, 403);

    let body: Record<string, unknown>;
    try { body = await req.json(); }
    catch { return json({ error: "Invalid request body." }, 400); }

    const companyName = String(body.company_name || "").trim();
    const fullName = String(body.admin_full_name || "").trim();
    const email = String(body.admin_email || "").trim().toLowerCase();
    const password = String(body.admin_password || "");
    if (!companyName || !fullName || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 6) {
      return json({ error: "Enter Verification Company name, Admin name, valid email and a password of at least 6 characters." }, 400);
    }

    const suffix = crypto.randomUUID().slice(0, 8);
    const slug = (slugify(companyName) || "verification-company") + "-" + suffix;
    const { data: tenant, error: tenantError } = await admin
      .from("verification_companies")
      .insert({ name: companyName, slug, is_active: true, created_by: caller.id })
      .select("id,name,slug")
      .single();
    if (tenantError || !tenant) return json({ error: "Could not create Verification Company: " + (tenantError?.message || "unknown error") }, 400);
    tenantId = tenant.id;

    // The existing auth trigger accepts only legacy roles. Create the Auth
    // identity with a harmless supported role, then set the tenant Admin
    // role and tenant ID through the service-role client immediately after.
    const { data: created, error: createError } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName, requested_role: "verifier" },
    });
    if (createError || !created.user) {
      await admin.from("verification_companies").delete().eq("id", tenantId);
      tenantId = null;
      return json({ error: "Verification Company was not created with an Admin account: " + (createError?.message || "unknown error") }, 400);
    }
    userId = created.user.id;

    const { error: updateError } = await admin.from("profiles").upsert({
      id: userId,
      email,
      full_name: fullName,
      role: "admin",
      verification_company_id: tenantId,
    }, { onConflict: "id" });

    if (updateError) {
      await admin.auth.admin.deleteUser(userId);
      userId = null;
      await admin.from("verification_companies").delete().eq("id", tenantId);
      tenantId = null;
      return json({ error: "Tenant Admin profile setup failed; temporary records were rolled back: " + updateError.message }, 500);
    }

    return json({
      success: true,
      message: "Verification Company and its Admin account were created.",
      verification_company: tenant,
      admin: { id: userId, email, full_name: fullName, role: "admin" },
    });
  } catch (error) {
    console.error("super-admin-create-company error:", error);
    return json({ error: error instanceof Error ? error.message : "Unexpected server error." }, 500);
  }
});
