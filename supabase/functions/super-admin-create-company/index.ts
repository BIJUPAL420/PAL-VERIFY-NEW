import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status, headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
function slugify(value: string) {
  return value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) return json({ error: "Please sign in as PAL Verify Super Admin." }, 401);
    const url = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !anonKey || !serviceKey) return json({ error: "Supabase server configuration is incomplete." }, 500);

    const callerClient = createClient(url, anonKey, {
      global: { headers: { Authorization: authHeader } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: { user: caller }, error: authError } = await callerClient.auth.getUser();
    if (authError || !caller || (caller.email || "").toLowerCase() !== "bijupalacc@gmail.com") {
      return json({ error: "Only PAL Verify Super Admin can create Verification Companies." }, 403);
    }

    const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: profile, error: profileError } = await admin
      .from("profiles").select("role").eq("id", caller.id).maybeSingle();
    if (profileError || profile?.role !== "admin") return json({ error: "Super Admin account is not authorized." }, 403);

    let body: Record<string, unknown>;
    try { body = await req.json(); } catch { return json({ error: "Invalid request body." }, 400); }
    const companyName = String(body.company_name || "").trim();
    const fullName = String(body.admin_full_name || "").trim();
    const email = String(body.admin_email || "").trim().toLowerCase();
    const password = String(body.admin_password || "");
    if (!companyName || !fullName || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 6) {
      return json({ error: "Enter company name, Admin name, valid email and password (minimum 6 characters)." }, 400);
    }

    const slug = (slugify(companyName) || "verification-company") + "-" + crypto.randomUUID().slice(0, 8);
    const { data: tenant, error: tenantError } = await admin
      .from("verification_companies")
      .insert({ name: companyName, slug, is_active: true, created_by: caller.id })
      .select("id,name,slug").single();
    if (tenantError || !tenant) return json({ error: "Could not create Verification Company: " + (tenantError?.message || "unknown error") }, 400);

    const { data: created, error: createError } = await admin.auth.admin.createUser({
      email, password, email_confirm: true,
      user_metadata: { full_name: fullName, requested_role: "verifier", verification_company_id: tenant.id },
    });
    if (createError || !created.user) {
      await admin.from("verification_companies").delete().eq("id", tenant.id);
      return json({ error: "Could not create tenant Admin account: " + (createError?.message || "unknown error") }, 400);
    }

    const { error: upsertError } = await admin.from("profiles").upsert({
      id: created.user.id, email, full_name: fullName, role: "admin",
      verification_company_id: tenant.id,
    }, { onConflict: "id" });

    if (upsertError) {
      await admin.auth.admin.deleteUser(created.user.id);
      await admin.from("verification_companies").delete().eq("id", tenant.id);
      return json({ error: "Tenant Admin profile setup failed; temporary records were rolled back: " + upsertError.message }, 500);
    }

    const { error: billingError } = await admin.from("billing_settings").insert({
      id: 1, per_case_rate: 0, verification_company_id: tenant.id,
    });
    if (billingError) {
      await admin.auth.admin.deleteUser(created.user.id);
      await admin.from("verification_companies").delete().eq("id", tenant.id);
      return json({ error: "Company Admin was created but tenant billing setup failed; temporary records were rolled back: " + billingError.message }, 500);
    }

    return json({
      success: true,
      verification_company: tenant,
      admin: { id: created.user.id, email, full_name: fullName, role: "admin" },
    });
  } catch (error) {
    console.error("super-admin-create-company error:", error);
    return json({ error: error instanceof Error ? error.message : "Unexpected server error." }, 500);
  }
});
