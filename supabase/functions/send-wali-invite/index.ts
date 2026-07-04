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

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const resendApiKey = Deno.env.get("RESEND_API_KEY");
    const fromEmail = Deno.env.get("RESEND_FROM_EMAIL") ?? "onboarding@resend.dev";

    console.log("API key starts with:", resendApiKey?.substring(0, 10));

    if (!resendApiKey) {
      console.error("RESEND_API_KEY not configured");
      return jsonResponse({ error: "Email service not configured" }, 500);
    }

    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    const { waliId } = await req.json();
    if (!waliId) {
      return jsonResponse({ error: "waliId is required" }, 400);
    }

    // Fetch wali record
    const { data: wali, error: waliError } = await supabase
      .from("walis")
      .select("*")
      .eq("id", waliId)
      .single();

    if (waliError || !wali) {
      console.error("Wali not found:", waliError);
      return jsonResponse({ error: "Wali record not found" }, 404);
    }

    // Fetch ward's profile name
    const { data: ward } = await supabase
      .from("profiles")
      .select("full_name")
      .eq("id", wali.ward_user_id)
      .single();

    const wardName = ward?.full_name ?? "Someone";
    const waliName = wali.name;

    // Build email HTML
    const emailHtml = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; color: #333;">
  <div style="text-align: center; margin-bottom: 24px;">
    <h1 style="color: #1B8F6E; font-size: 28px; margin-bottom: 4px;">Misaq</h1>
    <p style="color: #687076; font-size: 14px; margin-top: 0;">Islamic Marriage Platform</p>
  </div>

  <p style="font-size: 16px;">Assalamu Alaikum <strong>${waliName}</strong>,</p>

  <p style="font-size: 15px; line-height: 1.6;">
    <strong>${wardName}</strong> has invited you to be their <strong>wali (guardian)</strong> on Misaq — an Islamic marriage platform that follows the principles of Islam in the marriage process.
  </p>

  <div style="background: #F0FDF4; border: 1px solid #BBF7D0; border-radius: 8px; padding: 16px; margin: 24px 0;">
    <h3 style="margin-top: 0; color: #1B8F6E;">What is a Wali?</h3>
    <p style="font-size: 14px; line-height: 1.5; margin-bottom: 0;">
      In Islam, a wali (guardian) plays an essential role in the marriage process. As ${wardName}'s wali, you will be able to oversee their conversations and stay involved throughout their journey to find a spouse.
    </p>
  </div>

  <div style="text-align: center; margin: 32px 0;">
    <a href="https://misaq.app"
       style="background: #1B8F6E; color: white; padding: 14px 32px; border-radius: 8px; text-decoration: none; font-size: 16px; font-weight: 600; display: inline-block;">
      Accept or Decline Invitation
    </a>
  </div>

  <div style="background: #F9FAFB; border-radius: 8px; padding: 16px; margin: 24px 0;">
    <p style="font-size: 14px; line-height: 1.5; margin-top: 0;">
      <strong>To get started:</strong>
    </p>
    <ol style="font-size: 14px; line-height: 1.8; padding-left: 20px; margin-bottom: 0;">
      <li>Download the Misaq app from the App Store or Google Play</li>
      <li>Create an account using this email address (<strong>${wali.email}</strong>)</li>
      <li>You'll be automatically shown the confirmation screen</li>
    </ol>
  </div>

  <p style="font-size: 13px; color: #687076; margin-top: 32px; text-align: center;">
    If you did not expect this invitation, you can safely ignore this email.
  </p>

  <hr style="border: none; border-top: 1px solid #E5E7EB; margin: 24px 0;">

  <p style="font-size: 12px; color: #9CA3AF; text-align: center;">
    Misaq — Finding your partner, the halal way.<br>
    <a href="https://misaq.app" style="color: #1B8F6E;">misaq.app</a>
  </p>
</body>
</html>`;

    // Send via Resend API
    const resendResponse = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${resendApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: `Misaq <${fromEmail}>`,
        to: [wali.email],
        subject: `${wardName} has invited you to be their wali on Misaq`,
        html: emailHtml,
      }),
    });

    if (!resendResponse.ok) {
      const resendError = await resendResponse.text();
      console.error("Resend API error:", resendResponse.status, resendError);
      return jsonResponse({ error: "Failed to send email" }, 500);
    }

    const resendData = await resendResponse.json();
    console.log("Email sent successfully:", resendData.id);

    return jsonResponse({ success: true, emailId: resendData.id });
  } catch (err) {
    console.error("Unexpected error:", err);
    return jsonResponse({ error: "Internal server error" }, 500);
  }
});
