import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.8";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

function jsonResponse(data: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  try {
    const { batch_size, secret_key, app_download_url } = await req.json();

    // Authenticate
    const expectedKey = Deno.env.get("WAITLIST_SECRET_KEY");
    if (!secret_key || secret_key !== expectedKey) {
      return jsonResponse({ error: "Unauthorized" }, 403);
    }

    // Cap batch size
    const size = Math.min(batch_size || 50, 100);

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Fetch pending waitlist users
    const { data: users, error: queryError } = await supabase
      .from("waitlist")
      .select("*")
      .is("joined_at", null)
      .order("position", { ascending: true })
      .limit(size);

    if (queryError) {
      console.error("Error querying waitlist:", queryError);
      return jsonResponse({ error: "Internal server error" }, 500);
    }

    if (!users || users.length === 0) {
      return jsonResponse({
        sent_count: 0,
        message: "No pending waitlist users found",
      });
    }

    // Build batch email array
    const resendApiKey = Deno.env.get("RESEND_API_KEY");
    const fromEmail = Deno.env.get("RESEND_FROM_EMAIL") ?? "onboarding@resend.dev";

    if (!resendApiKey) {
      console.error("RESEND_API_KEY not configured");
      return jsonResponse({ error: "Email service not configured" }, 500);
    }

    const downloadUrl = app_download_url || "https://misaq.app";

    const emails = users.map((user) => ({
      from: `Misaq <${fromEmail}>`,
      to: [user.email],
      subject: `Assalamu Alaikum ${user.name} — Misaq is live 🤍`,
      html: `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; color: #333; background-color: #ffffff;">
  <div style="text-align: center; margin-bottom: 24px;">
    <h1 style="color: #1B8F6E; font-size: 28px; margin-bottom: 4px;">Misaq</h1>
    <p style="color: #687076; font-size: 14px; margin-top: 0;">The Sacred Covenant App</p>
  </div>

  <p style="font-size: 16px;">Assalamu Alaikum <strong>${user.name}</strong>,</p>

  <p style="font-size: 15px; line-height: 1.6;">
    Alhamdulillah — Misaq is now live. You have been selected for early access.
  </p>

  <div style="text-align: center; margin: 32px 0;">
    <a href="${downloadUrl}"
       style="background: #1B8F6E; color: white; padding: 14px 32px; border-radius: 8px; text-decoration: none; font-size: 16px; font-weight: 600; display: inline-block;">
      Download Misaq
    </a>
  </div>

  <p style="font-size: 15px; line-height: 1.6;">
    Jazak Allahu Khairan for your patience and trust.
  </p>

  <hr style="border: none; border-top: 1px solid #E5E7EB; margin: 24px 0;">

  <p style="font-size: 12px; color: #9CA3AF; text-align: center;">
    Misaq — The Sacred Covenant App
  </p>
</body>
</html>`,
    }));

    // Send via Resend batch endpoint
    const resendResponse = await fetch("https://api.resend.com/emails/batch", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${resendApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(emails),
    });

    if (!resendResponse.ok) {
      const resendError = await resendResponse.text();
      console.error("Resend batch API error:", resendResponse.status, resendError);
      return jsonResponse({ error: "Failed to send emails" }, 500);
    }

    const resendData = await resendResponse.json();
    console.log("Batch emails sent:", resendData);

    return jsonResponse({
      success: true,
      sent_count: users.length,
      emails_sent: users.map((u) => u.email),
    });
  } catch (err) {
    console.error("Unexpected error:", err);
    return jsonResponse({ error: (err as Error).message || "Internal server error" }, 500);
  }
});
