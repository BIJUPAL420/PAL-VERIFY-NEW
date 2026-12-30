import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function b64url(input: Uint8Array | string) {
  const bytes = typeof input === "string" ? new TextEncoder().encode(input) : input;
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function pemToArrayBuffer(pem: string) {
  const body = pem.replace(/-----BEGIN PRIVATE KEY-----/g, "").replace(/-----END PRIVATE KEY-----/g, "").replace(/\s/g, "");
  const binary = atob(body);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

async function getGoogleAccessToken() {
  const email = Deno.env.get("FIREBASE_CLIENT_EMAIL");
  const key = Deno.env.get("FIREBASE_PRIVATE_KEY")?.replace(/\\n/g, "\n");
  const project = Deno.env.get("FIREBASE_PROJECT_ID");
  if (!email || !key || !project) throw new Error("Firebase service-account secrets are missing.");
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = b64url(JSON.stringify({
    iss: email,
    scope: "https://www.googleapis.com/auth/firebase.messaging",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600,
  }));
  const unsigned = header + "." + claim;
  const cryptoKey = await crypto.subtle.importKey(
    "pkcs8", pemToArrayBuffer(key), { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"],
  );
  const signature = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", cryptoKey, new TextEncoder().encode(unsigned)));
  const assertion = unsigned + "." + b64url(signature);
  const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }),
  });
  const tokenData = await tokenResponse.json();
  if (!tokenResponse.ok) throw new Error(tokenData.error_description || tokenData.error || "Google OAuth failed.");
  return { accessToken: tokenData.access_token as string, project };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405, headers: cors });
  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return Response.json({ error: "Authorization required" }, { status: 401, headers: cors });
    const callerClient = createClient(supabaseUrl, anonKey, { global: { headers: { Authorization: authHeader } } });
    const { data: authData, error: authError } = await callerClient.auth.getUser();
    if (authError || !authData.user) return Response.json({ error: "Invalid session" }, { status: 401, headers: cors });
    const admin = createClient(supabaseUrl, serviceKey);
    const { data: caller } = await admin.from("profiles").select("id,role,verification_company_id").eq("id", authData.user.id).maybeSingle();
    if (!caller || !caller.verification_company_id || (authData.user.email || "").toLowerCase() === "bijupalacc@gmail.com") return Response.json({ error: "Only a Verification Company user can send tenant notifications." }, { status: 403, headers: cors });

    const body = await req.json();
    const event = String(body.event || "");
    const caseId = String(body.case_id || "");
    if (!caseId || !["case_assigned_supervisor", "case_assigned_verifier", "case_returned", "report_submitted", "final_status"].includes(event)) {
      return Response.json({ error: "Invalid event or case_id" }, { status: 400, headers: cors });
    }
    const { data: c, error: caseError } = await admin.from("cases").select("id,case_number,customer_name,employee_name,created_by,supervisor_id,verifier_id,status").eq("id", caseId).maybeSingle();
    if (caseError || !c) return Response.json({ error: "Case not found" }, { status: 404, headers: cors });
    if (c.verification_company_id !== caller.verification_company_id) return Response.json({ error: "This case belongs to another Verification Company." }, { status: 403, headers: cors });

    let recipientIds: string[] = [];
    let title = "PAL VERIFY";
    let message = "You have a case update.";
    const role = String(caller.role || "").toLowerCase();
    if (event === "case_assigned_supervisor") {
      if (!["admin", "company"].includes(role) || !c.supervisor_id) throw new Error("Not allowed to send this event.");
      recipientIds = [c.supervisor_id]; title = "New Case Assigned"; message = `Case ${c.case_number || ""} has been assigned to you.`;
    } else if (event === "case_assigned_verifier") {
      if (role !== "supervisor" || !c.verifier_id || c.supervisor_id !== caller.id) throw new Error("Not allowed to send this event.");
      recipientIds = [c.verifier_id]; title = "New Case Assigned"; message = `Case ${c.case_number || ""} has been assigned to you.`;
    } else if (event === "case_returned") {
      if (role !== "verifier" || c.verifier_id !== caller.id || !c.supervisor_id) throw new Error("Not allowed to send this event.");
      recipientIds = [c.supervisor_id]; title = "Case Returned"; message = `Case ${c.case_number || ""} has been returned to you.`;
    } else if (event === "report_submitted") {
      if (role !== "verifier" || c.verifier_id !== caller.id || !c.supervisor_id) throw new Error("Not allowed to send this event.");
      recipientIds = [c.supervisor_id]; title = "Report Submitted"; message = `Verifier submitted the report for case ${c.case_number || ""}.`;
    } else if (event === "final_status") {
      if (role !== "supervisor" || c.supervisor_id !== caller.id) throw new Error("Not allowed to send this event.");
      recipientIds = [...new Set([c.created_by].filter(Boolean))] as string[];
      title = "Case Reviewed"; message = `Final status updated for case ${c.case_number || ""}: ${c.status || "Updated"}.`;
    }
    if (!recipientIds.length) return Response.json({ ok: true, sent: 0 }, { headers: cors });

    const { data: tokens, error: tokenError } = await admin.from("device_push_tokens").select("id,device_token,user_id").in("user_id", recipientIds).eq("verification_company_id", caller.verification_company_id);
    if (tokenError) throw tokenError;
    if (!tokens?.length) return Response.json({ ok: true, sent: 0, reason: "No registered Android devices for recipient." }, { headers: cors });

    const { accessToken, project } = await getGoogleAccessToken();
    const results = await Promise.all(tokens.map(async (token) => {
      const response = await fetch(`https://fcm.googleapis.com/v1/projects/${project}/messages:send`, {
        method: "POST",
        headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({ message: {
          token: token.device_token,
          notification: { title, body: message },
          data: { event, case_id: caseId, case_number: c.case_number || "" },
          android: { priority: "HIGH", notification: { channel_id: "default" } },
        } }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok && [400, 404].includes(response.status)) {
        await admin.from("device_push_tokens").delete().eq("id", token.id);
      }
      return { ok: response.ok, status: response.status, result };
    }));
    return Response.json({ ok: true, sent: results.filter(x => x.ok).length, total: results.length, results }, { headers: cors });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : String(error) }, { status: 400, headers: cors });
  }
});