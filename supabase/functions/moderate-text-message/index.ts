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

// ─── Layer 0: Regex profanity filter ─────────────────────────────────

const PROFANITY_LIST = [
  "fuck", "fuk", "fck", "fuq", "fook", "fack",
  "shit", "sh1t", "sht",
  "bitch", "b1tch", "btch",
  "ass",
  "asshole", "arsehole",
  "dick", "d1ck",
  "pussy",
  "whore", "wh0re",
  "slut",
  "cunt",
  "bastard",
  "piss", "p1ss",
  "cock", "c0ck",
  "twat",
  "wanker",
  "bollocks",
  "motherfucker",
  "stfu", "gtfo",
  "bhenchod", "benchod", "bhenchd",
  "madarchod", "motherchod",
  "bc", "mc",
  "chutiya", "chutia", "chtiya",
  "gaandu", "gaand", "gandu",
  "harami", "haraamzada", "haramzada",
  "kutta", "kutti", "kutiya",
  "randi", "rndi",
  "sala", "saala", "saale",
  "haramkhor",
  "lund", "lodu", "tatto", "ullu",
  "kuss", "sharmoota", "sharmoot", "sharmuta",
  "kalb", "himar", "khara",
];

const PROFANITY_PHRASES = [
  "f*ck", "f**k", "s**t", "b*tch", "a**hole", "d*ck", "p*ssy", "sl*t", "c*nt",
  "bhen chod", "haram khor",
  "ibn el sharmoota", "ya kalb", "ya himar",
];

const PROFANITY_SET = new Set(PROFANITY_LIST);

function normalizeLeetspeak(text: string): string {
  return text
    .replace(/0/g, "o")
    .replace(/1/g, "i")
    .replace(/3/g, "e")
    .replace(/4/g, "a")
    .replace(/5/g, "s")
    .replace(/@/g, "a")
    .replace(/\$/g, "s");
}

function collapseRepeatedChars(word: string): string {
  return word.replace(/(.)\1+/g, "$1");
}

function stripSeparators(text: string): string {
  return text.replace(/[.\-_]/g, "");
}

function containsProfanity(content: string): boolean {
  const lower = content.toLowerCase();

  for (const phrase of PROFANITY_PHRASES) {
    if (lower.includes(phrase)) return true;
  }

  const rawWords = lower.split(/\s+/);
  for (const rawWord of rawWords) {
    const word = rawWord.replace(/^[^a-z0-9]+|[^a-z0-9]+$/gi, "");
    if (!word) continue;

    if (PROFANITY_SET.has(word)) return true;

    const stripped = stripSeparators(word);
    if (PROFANITY_SET.has(stripped)) return true;

    const leet = normalizeLeetspeak(word);
    if (PROFANITY_SET.has(leet)) return true;

    const leetStripped = stripSeparators(leet);
    if (PROFANITY_SET.has(leetStripped)) return true;

    const collapsed = collapseRepeatedChars(word);
    if (PROFANITY_SET.has(collapsed)) return true;

    const allNormalized = collapseRepeatedChars(leetStripped);
    if (PROFANITY_SET.has(allNormalized)) return true;
  }

  const joinedStripped = stripSeparators(lower);
  for (const phrase of PROFANITY_LIST) {
    if (phrase.length > 3 && joinedStripped.includes(phrase)) {
      const separatedPattern = new RegExp(
        phrase.split("").join("[.\\-_]+"),
        "i"
      );
      if (separatedPattern.test(lower)) return true;
    }
  }

  return false;
}

// ─── Layer 0: Regex contact info detection ───────────────────────────

const PLATFORMS =
  "whatsapp|whats\\s*app|insta(?:gram)?|snap(?:chat)?|facebook|fb|twitter|x|telegram|signal|discord|tik\\s*tok|youtube|viber|imo|skype|zoom|facetime|wechat|line";

const CONTACT_INFO_PATTERNS = [
  /(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{2,4}\)?[\s.-]?)?\d{3,}[\s.-]?\d{3,}/,
  /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/,
  /@[a-zA-Z0-9_.]{3,}/,
  /(?:https?:\/\/|www\.)[^\s]+/i,
  /\b[a-zA-Z0-9.-]+\.(?:com|org|net|io|co|me|app|dev|xyz)\b/i,
  /\b(?:my\s+number\s+is|my\s+email\s+is|dm\s+me|call\s+me\s+(?:on|at))\b/i,
  new RegExp(
    `\\b(?:add|message|msg|text|dm|hit)\\s+me\\s+(?:on|at|via)\\s+(?:${PLATFORMS})\\b`,
    "i"
  ),
  new RegExp(
    `\\b(?:my|here'?s?\\s+my)\\s+(?:${PLATFORMS})\\b`,
    "i"
  ),
  new RegExp(
    `\\blet'?s?\\s+(?:move|talk|switch|chat|go)\\s+(?:to|on)\\s+(?:${PLATFORMS})\\b`,
    "i"
  ),
  /\b(?:contact|reach)\s+me\s+(?:on|at|via)\b/i,
  new RegExp(
    `(?:give|gimme|share|send|drop)\\s+(?:me\\s+)?(?:your|ur)\\s+(?:${PLATFORMS})`,
    "i"
  ),
  new RegExp(
    `what(?:'?s|\\s+is)\\s+(?:your|ur)\\s+(?:${PLATFORMS})`,
    "i"
  ),
  new RegExp(
    `(?:your|ur)\\s+(?:${PLATFORMS})\\s+(?:id|handle|username)`,
    "i"
  ),
  new RegExp(
    `(?:hit\\s+me\\s+up|hmu)\\s+on\\s+(?:${PLATFORMS})`,
    "i"
  ),
  new RegExp(
    `(?:find|follow)\\s+me\\s+on\\s+(?:${PLATFORMS})`,
    "i"
  ),
  new RegExp(
    `connect\\s+(?:with\\s+me\\s+)?on\\s+(?:${PLATFORMS})`,
    "i"
  ),
  new RegExp(`(?:your|ur)\\s+(?:${PLATFORMS})\\s*\\??`, "i"),
  /(?:give|gimme|share|send|drop)\s+(?:me\s+)?(?:your|ur)\s+(?:number|email)/i,
  /what(?:'?s|\s+is)\s+(?:your|ur)\s+(?:number|email)/i,
  /can\s+i\s+(?:get|have)\s+(?:your|ur)\s+(?:number|email)/i,
  /(?:send|share)\s+(?:me\s+)?(?:your|ur)\s+(?:number|email)/i,
];

const PHONE_REGEX =
  /(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{2,4}\)?[\s.-]?)?\d{3,}[\s.-]?\d{3,}/;

function containsContactInfo(content: string): boolean {
  const preprocessed = content.replace(
    /(\d[\s.\-]){6,}\d/g,
    (match) => match.replace(/[\s.\-]/g, "")
  );

  if (PHONE_REGEX.test(content) || PHONE_REGEX.test(preprocessed)) {
    return true;
  }

  for (let i = 1; i < CONTACT_INFO_PATTERNS.length; i++) {
    if (CONTACT_INFO_PATTERNS[i].test(content)) return true;
  }

  for (let i = 1; i < CONTACT_INFO_PATTERNS.length; i++) {
    if (CONTACT_INFO_PATTERNS[i].test(preprocessed)) return true;
  }

  return false;
}

// ─── Layer 1: OpenAI Moderation API (FREE, multilingual) ─────────────

const BLOCKED_MODERATION_CATEGORIES = new Set([
  "sexual", "sexual/minors",
  "harassment", "harassment/threatening",
  "hate", "hate/threatening",
  "violence", "violence/graphic",
  "self-harm", "self-harm/instructions", "self-harm/intent",
]);

async function checkModerationApi(
  text: string
): Promise<{ flagged: boolean; categories: string[] }> {
  const openaiKey = Deno.env.get("OPENAI_API_KEY");
  if (!openaiKey) return { flagged: false, categories: [] };

  try {
    const res = await fetch("https://api.openai.com/v1/moderations", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${openaiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ model: "omni-moderation-latest", input: text }),
    });

    if (!res.ok) {
      console.error("Moderation API error:", res.status, await res.text());
      return { flagged: false, categories: [] };
    }

    const data = await res.json();
    const result = data.results?.[0];
    if (!result) return { flagged: false, categories: [] };

    const flaggedCats = Object.entries(result.categories)
      .filter(
        ([key, val]) => val === true && BLOCKED_MODERATION_CATEGORIES.has(key)
      )
      .map(([key]) => key);

    return { flagged: flaggedCats.length > 0, categories: flaggedCats };
  } catch (err) {
    console.error("Moderation API error:", err);
    return { flagged: false, categories: [] };
  }
}

// ─── Layer 2: GPT-4o-mini contact info detection ─────────────────────

async function checkContactInfoAI(
  text: string
): Promise<{ blocked: boolean; reason: string }> {
  const openaiKey = Deno.env.get("OPENAI_API_KEY");
  if (!openaiKey) return { blocked: false, reason: "" };

  try {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${openaiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        temperature: 0,
        max_tokens: 100,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content:
              'You are a content moderator for a Muslim marriage app. Analyze the message and determine if it contains or requests contact information in ANY language worldwide.\n\nDetect ALL of the following:\n- Phone numbers in any format: digits, spelled out in English (zero three zero zero), Urdu (sifar teen sifar sifar), Hindi (shunya teen), Arabic (sifr thalatha), or ANY other language\n- Email addresses or descriptions of them in any language (e.g., "at the rate", "arroba" in Spanish)\n- Social media handles/usernames (@username or described verbally)\n- Platform names with intent to move off-app: WhatsApp, Instagram, Snapchat, Telegram, etc. — in any language (e.g., "mera insta hai...", "mon instagram c\'est...", "mi instagram es...")\n- URLs/websites or descriptions of them\n- Any creative attempt to share contact details in any language, including coded language, transliteration, or mixing languages\n\nRespond ONLY with JSON: {"blocked": true/false, "reason": "brief explanation"}',
          },
          { role: "user", content: text },
        ],
      }),
    });

    if (!res.ok) {
      console.error("GPT-4o-mini error:", res.status, await res.text());
      return { blocked: false, reason: "" };
    }

    const data = await res.json();
    const parsed = JSON.parse(
      data.choices?.[0]?.message?.content ?? '{"blocked":false}'
    );
    return { blocked: parsed.blocked ?? false, reason: parsed.reason ?? "" };
  } catch (err) {
    console.error("GPT-4o-mini error:", err);
    return { blocked: false, reason: "" };
  }
}

// ─── Main handler ───────────────────────────────────────────────────

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const { content, senderId, conversationId } = await req.json();

    if (!content || !senderId || !conversationId) {
      return jsonResponse(
        { error: "content, senderId, and conversationId are required" },
        400
      );
    }

    console.log(`[moderate-text] Checking message from ${senderId}: "${content.substring(0, 100)}"`);

    // Layer 0: Regex checks (instant, free)
    const regexProfanity = containsProfanity(content);
    const regexContact = containsContactInfo(content);
    console.log(`[moderate-text] Layer 0 (regex): profanity=${regexProfanity}, contact=${regexContact}`);

    if (regexProfanity) {
      console.log("[moderate-text] Layer 0: BLOCKED — profanity detected by regex");
      return jsonResponse({ allowed: false, reason: "profanity" });
    }

    if (regexContact) {
      console.log("[moderate-text] Layer 0: BLOCKED — contact info detected by regex");
      return jsonResponse({ allowed: false, reason: "contact_info" });
    }

    // Layer 1: OpenAI Moderation API (FREE, multilingual profanity)
    console.log("[moderate-text] Layer 1 (Moderation API) calling...");
    try {
      const modResult = await checkModerationApi(content);
      console.log("[moderate-text] Layer 1 result:", JSON.stringify(modResult));
      if (modResult.flagged) {
        console.log("[moderate-text] Layer 1: BLOCKED — flagged categories:", modResult.categories);
        return jsonResponse({ allowed: false, reason: "profanity" });
      }
    } catch (err) {
      // Text: fail open on AI error — regex already caught obvious stuff
      console.error("[moderate-text] Layer 1 ERROR (failing open):", err);
    }

    // Layer 2: GPT-4o-mini contact info analysis
    console.log("[moderate-text] Layer 2 (GPT-4o-mini) calling...");
    try {
      const aiResult = await checkContactInfoAI(content);
      console.log("[moderate-text] Layer 2 result:", JSON.stringify(aiResult));
      if (aiResult.blocked) {
        console.log("[moderate-text] Layer 2: BLOCKED —", aiResult.reason);
        return jsonResponse({ allowed: false, reason: "contact_info" });
      }
    } catch (err) {
      // Text: fail open on AI error
      console.error("[moderate-text] Layer 2 ERROR (failing open):", err);
    }

    // All clear
    console.log("[moderate-text] Final decision: allowed=true — all layers passed");
    return jsonResponse({ allowed: true });
  } catch (err) {
    console.error("[moderate-text] Unexpected error:", err);
    // Text: fail open on unexpected error
    return jsonResponse({ allowed: true });
  }
});
