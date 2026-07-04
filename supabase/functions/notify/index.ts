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

const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";
const CHUNK_SIZE = 100;

type PushMessage = {
  to: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
  sound?: string;
  priority?: string;
};

async function sendPushMessages(
  supabase: ReturnType<typeof createClient>,
  messages: PushMessage[]
) {
  if (messages.length === 0) return;

  for (let i = 0; i < messages.length; i += CHUNK_SIZE) {
    const chunk = messages.slice(i, i + CHUNK_SIZE);
    try {
      const response = await fetch(EXPO_PUSH_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify(chunk),
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error("Expo Push API error:", response.status, errorText);
        continue;
      }

      const json = await response.json();
      const results = json.data ?? [];

      // Clean up invalid tokens
      for (let j = 0; j < results.length; j++) {
        const r = results[j];
        if (
          r.status !== "ok" &&
          (r.details?.error === "DeviceNotRegistered" ||
            r.details?.error === "InvalidCredentials")
        ) {
          console.log("Removing invalid token:", chunk[j].to);
          await supabase
            .from("push_tokens")
            .delete()
            .eq("expo_push_token", chunk[j].to);
        }
      }
    } catch (err) {
      console.error("Push chunk error:", err);
    }
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    const { userId, type, title, body, data } = await req.json();

    if (!userId || !type || !title || !body) {
      return jsonResponse(
        { error: "userId, type, title, and body are required" },
        400
      );
    }

    // 1. Check user's notification preferences
    const { data: profile } = await supabase
      .from("profiles")
      .select("notification_preferences")
      .eq("id", userId)
      .single();

    const prefs = profile?.notification_preferences ?? {};
    if (prefs[type] === false) {
      console.log(`User ${userId} has disabled ${type} notifications, skipping`);
      return jsonResponse({ success: true, skipped: true, reason: "disabled" });
    }

    // 2. Insert notification record
    const { data: notification, error: insertError } = await supabase
      .from("notifications")
      .insert({
        user_id: userId,
        type,
        title,
        body,
        data: data ?? {},
      })
      .select("id")
      .single();

    if (insertError) {
      console.error("Failed to insert notification:", insertError);
      return jsonResponse({ error: "Failed to create notification" }, 500);
    }

    // 3. Fetch user's push tokens
    const { data: tokens } = await supabase
      .from("push_tokens")
      .select("expo_push_token")
      .eq("user_id", userId)
      .eq("enabled", true);

    if (!tokens || tokens.length === 0) {
      console.log(`No push tokens for user ${userId}`);
      return jsonResponse({ success: true, sent: false, reason: "no_tokens" });
    }

    // 4. Send push notifications
    const messages: PushMessage[] = tokens.map((t) => ({
      to: t.expo_push_token,
      title,
      body,
      data: { type, notificationId: notification.id, ...(data ?? {}) },
      sound: "default",
      priority: "high",
    }));

    await sendPushMessages(supabase, messages);

    // 5. Mark notification as sent
    await supabase
      .from("notifications")
      .update({ sent: true })
      .eq("id", notification.id);

    console.log(`Notification sent to user ${userId}: ${type}`);
    return jsonResponse({ success: true, notificationId: notification.id });
  } catch (err) {
    console.error("Unexpected error:", err);
    return jsonResponse({ error: "Internal server error" }, 500);
  }
});
