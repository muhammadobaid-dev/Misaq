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
const CHUNK_SIZE = 100; // Expo max per request

type PushMessage = {
  to: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
  sound?: string;
  priority?: string;
};

type PushResult = {
  sent: number;
  failed: number;
  invalidTokens: string[];
};

async function sendPushChunk(messages: PushMessage[]): Promise<{
  results: Array<{ status: string; message?: string; details?: { error?: string } }>;
}> {
  const response = await fetch(EXPO_PUSH_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify(messages),
  });

  if (!response.ok) {
    const errorText = await response.text();
    console.error("Expo Push API error:", response.status, errorText);
    throw new Error(`Expo Push API returned ${response.status}`);
  }

  const json = await response.json();
  return { results: json.data ?? [] };
}

async function removeInvalidTokens(
  supabase: ReturnType<typeof createClient>,
  tokens: string[]
) {
  if (tokens.length === 0) return;
  console.log("Removing invalid tokens:", tokens);
  for (const token of tokens) {
    await supabase.from("push_tokens").delete().eq("expo_push_token", token);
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

    const { tokens, title, body, data } = await req.json();

    if (!tokens || !Array.isArray(tokens) || tokens.length === 0) {
      return jsonResponse({ error: "tokens array is required" }, 400);
    }
    if (!title || !body) {
      return jsonResponse({ error: "title and body are required" }, 400);
    }

    // Build messages
    const messages: PushMessage[] = tokens.map((token: string) => ({
      to: token,
      title,
      body,
      data: data ?? {},
      sound: "default",
      priority: "high",
    }));

    // Send in chunks
    const result: PushResult = { sent: 0, failed: 0, invalidTokens: [] };

    for (let i = 0; i < messages.length; i += CHUNK_SIZE) {
      const chunk = messages.slice(i, i + CHUNK_SIZE);
      try {
        const { results } = await sendPushChunk(chunk);

        for (let j = 0; j < results.length; j++) {
          const r = results[j];
          if (r.status === "ok") {
            result.sent++;
          } else {
            result.failed++;
            // Remove invalid/unregistered tokens
            if (
              r.details?.error === "DeviceNotRegistered" ||
              r.details?.error === "InvalidCredentials"
            ) {
              result.invalidTokens.push(chunk[j].to);
            }
            console.error("Push failed for token:", chunk[j].to, r);
          }
        }
      } catch (chunkError) {
        console.error("Chunk send error:", chunkError);
        result.failed += chunk.length;
      }
    }

    // Clean up invalid tokens
    await removeInvalidTokens(supabase, result.invalidTokens);

    console.log("Push result:", result);
    return jsonResponse({
      success: true,
      sent: result.sent,
      failed: result.failed,
      invalidTokensRemoved: result.invalidTokens.length,
    });
  } catch (err) {
    console.error("Unexpected error:", err);
    return jsonResponse({ error: "Internal server error" }, 500);
  }
});
