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

// Graduated warning levels
const LEVEL_CONFIG: Record<
  number,
  { action: string; accountStatus?: string; durationHours?: number; authBan?: boolean }
> = {
  1: { action: "warning" },
  2: { action: "second_warning" },
  3: { action: "48h_pause", accountStatus: "paused", durationHours: 48 },
  4: { action: "7d_suspend", accountStatus: "suspended", durationHours: 168 },
  5: { action: "permanent_ban", accountStatus: "banned", authBan: true },
};

const NOTIFICATION_MESSAGES: Record<
  number,
  { title: string; body: string }
> = {
  1: {
    title: "Important Account Notice",
    body: "Your account has received a warning. Open the app for details.",
  },
  2: {
    title: "Important Account Notice",
    body: "Your account has received a warning. Open the app for details.",
  },
  3: {
    title: "Account Paused",
    body: "Your account has been paused for 48 hours. Open the app for details.",
  },
  4: {
    title: "Account Suspended",
    body: "Your account has been suspended for 7 days. Open the app for details.",
  },
  5: {
    title: "Account Suspended",
    body: "Your account has been permanently suspended. Open the app for details.",
  },
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    const { userId, warningLevel, reason, reportId } = await req.json();

    if (!userId || !warningLevel || !reason) {
      return jsonResponse(
        { error: "userId, warningLevel, and reason are required" },
        400
      );
    }

    const level = Number(warningLevel);
    const config = LEVEL_CONFIG[level];
    if (!config) {
      return jsonResponse(
        { error: `Invalid warningLevel: ${level}. Must be 1-5.` },
        400
      );
    }

    // 1. Calculate expiration for timed actions (levels 3-4)
    let actionExpiresAt: string | null = null;
    if (config.durationHours) {
      actionExpiresAt = new Date(
        Date.now() + config.durationHours * 60 * 60 * 1000
      ).toISOString();
    }

    // 2. Insert warning record
    const { data: warning, error: warningError } = await supabase
      .from("warnings")
      .insert({
        user_id: userId,
        warning_level: level,
        reason,
        report_id: reportId || null,
        action_taken: config.action,
        action_expires_at: actionExpiresAt,
      })
      .select("id")
      .single();

    if (warningError) {
      console.error("Failed to insert warning:", warningError);
      return jsonResponse({ error: "Failed to create warning" }, 500);
    }

    // 3. Update profile: increment warning_count + set account_status
    const profileUpdate: Record<string, unknown> = {};

    // Fetch current warning_count
    const { data: profile } = await supabase
      .from("profiles")
      .select("warning_count")
      .eq("id", userId)
      .single();

    profileUpdate.warning_count = (profile?.warning_count ?? 0) + 1;

    if (config.accountStatus) {
      profileUpdate.account_status = config.accountStatus;
      profileUpdate.account_status_until = actionExpiresAt;
    }

    const { error: profileError } = await supabase
      .from("profiles")
      .update(profileUpdate)
      .eq("id", userId);

    if (profileError) {
      console.error("Failed to update profile:", profileError);
    }

    // 4. Only permanent ban (level 5) uses Supabase Auth ban.
    // Levels 3-4 rely on account_status in profiles table so users
    // can still log in and see the restricted screen / appeal.
    if (config.authBan) {
      const { error: banError } =
        await supabase.auth.admin.updateUserById(userId, {
          ban_duration: "87600h",
        });

      if (banError) {
        console.error("Failed to ban user via auth:", banError);
      } else {
        console.log(`User ${userId} permanently banned via auth`);
      }
    }

    // 5. Send push notification via notify Edge Function
    const notifMsg = NOTIFICATION_MESSAGES[level];
    if (notifMsg) {
      try {
        await supabase.functions.invoke("notify", {
          body: {
            userId,
            type: "account_warning",
            title: notifMsg.title,
            body: notifMsg.body,
            data: { warningId: warning.id },
          },
        });
      } catch (notifErr) {
        console.error("Failed to send warning notification:", notifErr);
      }
    }

    // 6. If reportId provided, update report status
    if (reportId) {
      const reportStatus =
        level >= 5 ? "resolved_ban" : "resolved_warning";
      const { error: reportError } = await supabase
        .from("reports")
        .update({ status: reportStatus })
        .eq("id", reportId);

      if (reportError) {
        console.error("Failed to update report status:", reportError);
      }
    }

    console.log(
      `Warning applied: user=${userId} level=${level} action=${config.action}`
    );

    return jsonResponse({
      success: true,
      warningId: warning.id,
      action: config.action,
      accountStatus: config.accountStatus ?? "active",
      expiresAt: actionExpiresAt,
    });
  } catch (err) {
    console.error("Unexpected error:", err);
    return jsonResponse({ error: "Internal server error" }, 500);
  }
});
