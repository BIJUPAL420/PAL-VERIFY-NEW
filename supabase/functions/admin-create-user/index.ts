import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-api-version",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Max-Age": "86400",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) return json({ error: "Please sign in again." }, 401);

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!serviceKey) return json({ error: "Server configuration is missing the service role secret." }, 500);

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
      .from("profiles").select("role").eq("id", caller.id).maybeSingle();
    if (roleError || callerProfile?.role !== "admin") return json({ error: "Only an Admin can create accounts." }, 403);

    const body = await req.json();
    const full_name = String(body.full_name || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const role = String(body.role || "");
    const company_code = String(body.company_code || "").trim();

    if (!full_name || !email || password.length < 6) {
      return json({ error: "Enter name, a valid email, and a password of at least 6 characters." }, 400);
    }
    if (!["admin", "company", "supervisor", "verifier"].includes(role)) {
      return json({ error: "Invalid account role." }, 400);
    }
    if (role === "company" && !company_code) return json({ error: "Company pass/code is required." }, 400);

    const { data: created, error: createError } = await adminClient.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: {
        full_name,
        requested_role: role === "company" ? "company" : "verifier",
        company_code: role === "company" ? company_code : "",
      },
    });
    if (createError || !created.user) return json({ error: createError?.message || "Could not create account." }, 400);

    const { error: profileError } = await adminClient
      .from("profiles")
      .update({ full_name, email, role })
      .eq("id", created.user.id);

    if (profileError) {
      await adminClient.auth.admin.deleteUser(created.user.id);
      return json({ error: "Account setup failed: " + profileError.message }, 500);
    }

    return json({ success: true, message: "Account created successfully.", user: { id: created.user.id, email, full_name, role } });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Unexpected server error." }, 500);
  }
});
