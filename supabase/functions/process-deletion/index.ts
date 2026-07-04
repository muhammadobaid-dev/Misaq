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
    const fromEmail =
      Deno.env.get("RESEND_FROM_EMAIL") ?? "onboarding@resend.dev";
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    const { userId, action } = await req.json();

    if (!userId || !action) {
      return jsonResponse({ error: "userId and action are required" }, 400);
    }

    // ─── Send confirmation email ─────────────────────────────────
    if (action === "send-confirmation") {
      const { data: profile } = await supabase
        .from("profiles")
        .select("full_name")
        .eq("id", userId)
        .single();

      const { data: authData } =
        await supabase.auth.admin.getUserById(userId);
      const email = authData?.user?.email;
      const name = profile?.full_name ?? "User";

      if (!email || !resendApiKey) {
        return jsonResponse({ error: "Cannot send email" }, 500);
      }

      const { data: deletion } = await supabase
        .from("account_deletions")
        .select("scheduled_for")
        .eq("user_id", userId)
        .eq("status", "pending")
        .order("created_at", { ascending: false })
        .limit(1)
        .single();

      const scheduledDate = deletion?.scheduled_for
        ? new Date(deletion.scheduled_for).toLocaleDateString("en-US", {
            month: "long",
            day: "numeric",
            year: "numeric",
          })
        : "30 days from now";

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

  <p style="font-size: 16px;">Assalamu Alaikum <strong>${name}</strong>,</p>

  <p style="font-size: 15px; line-height: 1.6;">
    We've received your request to delete your Misaq account. Your account has been scheduled for permanent deletion on <strong>${scheduledDate}</strong>.
  </p>

  <div style="background: #FFF3E0; border: 1px solid #FFE0B2; border-radius: 8px; padding: 16px; margin: 24px 0;">
    <h3 style="margin-top: 0; color: #E65100;">Important: 30-Day Grace Period</h3>
    <p style="font-size: 14px; line-height: 1.5; margin-bottom: 0;">
      You have <strong>30 days</strong> to change your mind. Simply sign back into the app before ${scheduledDate} and you'll be given the option to cancel the deletion and restore your account.
    </p>
  </div>

  <div style="background: #FFEBEE; border: 1px solid #FFCDD2; border-radius: 8px; padding: 16px; margin: 24px 0;">
    <h3 style="margin-top: 0; color: #B71C1C;">What will be deleted:</h3>
    <ul style="font-size: 14px; line-height: 1.8; padding-left: 20px; margin-bottom: 0;">
      <li>Your profile and all photos</li>
      <li>Your matches and conversations</li>
      <li>Your verification documents</li>
      <li>Your wali (guardian) connections</li>
      <li>All other account data</li>
    </ul>
  </div>

  <p style="font-size: 14px; line-height: 1.6; color: #687076;">
    If you did not request this deletion, please sign into your account immediately and cancel it. If you need assistance, contact our support team.
  </p>

  <hr style="border: none; border-top: 1px solid #E5E7EB; margin: 24px 0;">

  <p style="font-size: 12px; color: #9CA3AF; text-align: center;">
    Misaq — Finding your partner, the halal way.<br>
    <a href="https://misaq.app" style="color: #1B8F6E;">misaq.app</a>
  </p>
</body>
</html>`;

      const resendResponse = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: `Misaq <${fromEmail}>`,
          to: [email],
          subject: "Your Misaq Account Deletion is Scheduled",
          html: emailHtml,
        }),
      });

      if (!resendResponse.ok) {
        const resendError = await resendResponse.text();
        console.error(
          "Resend API error:",
          resendResponse.status,
          resendError
        );
        return jsonResponse({ error: "Failed to send email" }, 500);
      }

      const resendData = await resendResponse.json();
      console.log("Deletion confirmation email sent:", resendData.id);

      return jsonResponse({ success: true, emailId: resendData.id });
    }

    // ─── Execute permanent deletion ──────────────────────────────
    if (action === "execute") {
      // Verify deletion record exists and grace period has passed
      const { data: deletion } = await supabase
        .from("account_deletions")
        .select("*")
        .eq("user_id", userId)
        .eq("status", "pending")
        .lte("scheduled_for", new Date().toISOString())
        .single();

      if (!deletion) {
        return jsonResponse(
          { error: "No eligible deletion found" },
          404
        );
      }

      console.log(
        `Executing permanent deletion for user ${userId}`
      );

      // Delete in FK-safe order:

      // 1. Messages (via conversation IDs)
      const { data: convs } = await supabase
        .from("conversations")
        .select("id")
        .or(`user1_id.eq.${userId},user2_id.eq.${userId}`);

      if (convs?.length) {
        for (const conv of convs) {
          await supabase
            .from("messages")
            .delete()
            .eq("conversation_id", conv.id);
        }
      }

      // 2. Conversations
      await supabase
        .from("conversations")
        .delete()
        .or(`user1_id.eq.${userId},user2_id.eq.${userId}`);

      // 3. Matches (both directions)
      await supabase
        .from("matches")
        .delete()
        .or(`user_id.eq.${userId},matched_user_id.eq.${userId}`);

      // 4. Walis
      await supabase
        .from("walis")
        .delete()
        .eq("ward_user_id", userId);

      // 5. Notifications
      await supabase
        .from("notifications")
        .delete()
        .eq("user_id", userId);

      // 6. Push tokens
      await supabase
        .from("push_tokens")
        .delete()
        .eq("user_id", userId);

      // 7. Reports (filed by user)
      await supabase
        .from("reports")
        .delete()
        .eq("reporter_id", userId);

      // 8. Blocked users (both directions)
      await supabase
        .from("blocked_users")
        .delete()
        .or(`blocker_id.eq.${userId},blocked_user_id.eq.${userId}`);

      // 9. Warnings
      await supabase
        .from("warnings")
        .delete()
        .eq("user_id", userId);

      // 10. Storage: profile photos
      const { data: photoFiles } = await supabase.storage
        .from("profile-photos")
        .list(userId);
      if (photoFiles?.length) {
        await supabase.storage
          .from("profile-photos")
          .remove(photoFiles.map((f) => `${userId}/${f.name}`));
      }

      // 11. Storage: verification docs
      const { data: verificationFiles } = await supabase.storage
        .from("verification-docs")
        .list(userId);
      if (verificationFiles?.length) {
        await supabase.storage
          .from("verification-docs")
          .remove(
            verificationFiles.map((f) => `${userId}/${f.name}`)
          );
      }

      // 12. Mark deletion record as completed
      await supabase
        .from("account_deletions")
        .update({
          status: "completed",
          completed_at: new Date().toISOString(),
        })
        .eq("id", deletion.id);

      // 13. Delete other deletion records for this user
      await supabase
        .from("account_deletions")
        .delete()
        .eq("user_id", userId)
        .neq("id", deletion.id);

      // 14. Delete profile
      await supabase.from("profiles").delete().eq("id", userId);

      // 15. Delete auth user
      const { error: authError } =
        await supabase.auth.admin.deleteUser(userId);
      if (authError) {
        console.error("Failed to delete auth user:", authError);
      }

      console.log(`Permanent deletion completed for user ${userId}`);

      return jsonResponse({ success: true, deleted: true });
    }

    return jsonResponse({ error: "Invalid action" }, 400);
  } catch (err) {
    console.error("Unexpected error:", err);
    return jsonResponse({ error: "Internal server error" }, 500);
  }
});
