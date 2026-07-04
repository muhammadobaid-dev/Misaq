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

const REFERRAL_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function generateReferralCode(): string {
  let code = "MSQ-";
  for (let i = 0; i < 4; i++) {
    code += REFERRAL_CHARS.charAt(
      Math.floor(Math.random() * REFERRAL_CHARS.length)
    );
  }
  return code;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  try {
    const { name, email, country, phone, sms_consent, referral_code } = await req.json();

    // Validate required fields
    if (
      !name ||
      typeof name !== "string" ||
      !name.trim() ||
      !email ||
      typeof email !== "string" ||
      !email.trim()
    ) {
      return jsonResponse({ error: "Name and email are required" }, 400);
    }

    const trimmedName = name.trim();
    const normalizedEmail = email.trim().toLowerCase();

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Check if email already exists
    const { data: existing, error: existingError } = await supabase
      .from("waitlist")
      .select("position, referral_code")
      .eq("email", normalizedEmail)
      .maybeSingle();

    if (existingError) {
      console.error("Error checking existing email:", existingError);
      return jsonResponse({ error: "Internal server error" }, 500);
    }

    if (existing) {
      const { count } = await supabase
        .from("waitlist")
        .select("*", { count: "exact", head: true });

      return jsonResponse({
        success: true,
        position: existing.position,
        referral_code: existing.referral_code,
        total_on_waitlist: count ?? 0,
        already_registered: true,
      });
    }

    // Generate unique referral code
    let newCode = "";
    for (let attempt = 0; attempt < 5; attempt++) {
      const candidate = generateReferralCode();
      const { data: collision } = await supabase
        .from("waitlist")
        .select("id")
        .eq("referral_code", candidate)
        .maybeSingle();

      if (!collision) {
        newCode = candidate;
        break;
      }
    }

    if (!newCode) {
      console.error("Failed to generate unique referral code after 5 attempts");
      return jsonResponse({ error: "Internal server error" }, 500);
    }

    // Get current count for position
    const { count } = await supabase
      .from("waitlist")
      .select("*", { count: "exact", head: true });

    const position = (count ?? 0) + 1;

    // Determine referred_by_code
    const referredByCode =
      referral_code && typeof referral_code === "string" && referral_code.trim()
        ? referral_code.trim()
        : null;

    // Insert new waitlist entry
    const { error: insertError } = await supabase.from("waitlist").insert({
      name: trimmedName,
      email: normalizedEmail,
      country: country || null,
      phone: phone || null,
      // Strict boolean coercion — only literal true becomes true; any other
      // truthy value (string, 1, …) stores as false so a misbehaving client
      // can't trick us into recording consent.
      sms_consent: sms_consent === true,
      referral_code: newCode,
      referred_by_code: referredByCode,
      position,
    });

    if (insertError) {
      console.error("Error inserting waitlist entry:", insertError);
      return jsonResponse({ error: "Internal server error" }, 500);
    }

    // Bump referrer's position if applicable
    if (referredByCode && referredByCode !== newCode) {
      const { data: referrer } = await supabase
        .from("waitlist")
        .select("id, position")
        .eq("referral_code", referredByCode)
        .maybeSingle();

      if (referrer && referrer.position > 1) {
        await supabase
          .from("waitlist")
          .update({ position: referrer.position - 1 })
          .eq("id", referrer.id);
      }
    }

    // Send confirmation email via Resend (non-blocking)
    try {
      const resendApiKey = Deno.env.get("RESEND_API_KEY");
      const fromEmail = Deno.env.get("RESEND_FROM_EMAIL") ?? "onboarding@resend.dev";

      if (resendApiKey) {
        const emailHtml = `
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

  <p style="font-size: 16px;">Assalamu Alaikum <strong>${trimmedName}</strong>,</p>

  <p style="font-size: 15px; line-height: 1.6;">
    You are <strong>#${position}</strong> on the Misaq waitlist.
  </p>

  <div style="background: #F0FDF4; border: 1px solid #BBF7D0; border-radius: 8px; padding: 16px; margin: 24px 0;">
    <h3 style="margin-top: 0; color: #1B8F6E;">Your Personal Referral Link</h3>
    <p style="font-size: 14px; line-height: 1.5; margin-bottom: 8px;">
      <a href="https://misaq.app?ref=${newCode}" style="color: #1B8F6E; font-weight: 600; word-break: break-all;">https://misaq.app?ref=${newCode}</a>
    </p>
    <p style="font-size: 13px; color: #687076; margin-bottom: 0;">
      Share this link with friends and family. Every person who joins using your link moves you closer to the front of the queue.
    </p>
  </div>

  <hr style="border: none; border-top: 1px solid #E5E7EB; margin: 24px 0;">

  <p style="font-size: 12px; color: #9CA3AF; text-align: center;">
    Misaq — The Sacred Covenant App
  </p>
</body>
</html>`;

        const resendResponse = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${resendApiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from: `Misaq <${fromEmail}>`,
            to: [normalizedEmail],
            subject: "You're on the Misaq waitlist 🤍",
            html: emailHtml,
          }),
        });

        if (!resendResponse.ok) {
          const resendError = await resendResponse.text();
          console.error("Resend API error:", resendResponse.status, resendError);
        } else {
          const resendData = await resendResponse.json();
          console.log("Confirmation email sent:", resendData.id);
        }
      } else {
        console.error("RESEND_API_KEY not configured, skipping email");
      }
    } catch (emailErr) {
      console.error("Failed to send confirmation email:", emailErr);
    }

    return jsonResponse({
      success: true,
      position,
      referral_code: newCode,
      total_on_waitlist: position,
    });
  } catch (err) {
    console.error("Unexpected error:", err);
    return jsonResponse({ error: (err as Error).message || "Internal server error" }, 500);
  }
});
