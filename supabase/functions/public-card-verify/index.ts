import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return new Response(JSON.stringify({ error: "Method not allowed" }), { status: 405, headers: { ...cors, "Content-Type": "application/json" } });

  try {
    const { token } = await req.json();
    if (typeof token !== "string" || !/^[a-f0-9]{48}$/.test(token)) {
      return new Response(JSON.stringify({ valid: false }), { status: 200, headers: { ...cors, "Content-Type": "application/json" } });
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );

    const { data, error } = await supabase
      .from("profiles")
      .select("full_name, employee_id, designation, role, company_name")
      .eq("public_card_token", token)
      .maybeSingle();

    if (error) throw error;
    const valid = !!data && !!String(data.employee_id || "").trim();
    const result = valid ? {
      valid: true,
      employee_name: data.full_name || "Employee",
      employee_id: data.employee_id,
      designation: data.designation || data.role || "",
      company_name: data.company_name || "PAL VERIFY",
    } : { valid: false };

    return new Response(JSON.stringify(result), {
      status: 200,
      headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error("public-card-verify:", error);
    return new Response(JSON.stringify({ error: "Verification temporarily unavailable" }), {
      status: 500,
      headers: { ...cors, "Content-Type": "application/json" },
    });
  }
});
