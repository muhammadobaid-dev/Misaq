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

// ─── Profanity filter (exact copy from chat-service.ts) ─────────────

const PROFANITY_LIST = [
  // English vulgar words and variations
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
  // Roman Urdu vulgar words and variations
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
  // Transliterated Arabic vulgar words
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

  // Check multi-word phrases first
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

  // Check joined words with separators stripped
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

// ─── Contact info detection (exact copy from chat-service.ts) ───────

const PLATFORMS =
  "whatsapp|whats\\s*app|insta(?:gram)?|snap(?:chat)?|facebook|fb|twitter|x|telegram|signal|discord|tik\\s*tok|youtube|viber|imo|skype|zoom|facetime|wechat|line";

const CONTACT_INFO_PATTERNS = [
  // Phone numbers
  /(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{2,4}\)?[\s.-]?)?\d{3,}[\s.-]?\d{3,}/,
  // Email addresses
  /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/,
  // @handles
  /@[a-zA-Z0-9_.]{3,}/,
  // URLs
  /(?:https?:\/\/|www\.)[^\s]+/i,
  // Domain patterns
  /\b[a-zA-Z0-9.-]+\.(?:com|org|net|io|co|me|app|dev|xyz)\b/i,
  // Contact-sharing phrases
  /\b(?:my\s+number\s+is|my\s+email\s+is|dm\s+me|call\s+me\s+(?:on|at))\b/i,
  // Intent: "add me on" + platform
  new RegExp(
    `\\b(?:add|message|msg|text|dm|hit)\\s+me\\s+(?:on|at|via)\\s+(?:${PLATFORMS})\\b`,
    "i"
  ),
  // Intent: "my whatsapp is"
  new RegExp(
    `\\b(?:my|here'?s?\\s+my)\\s+(?:${PLATFORMS})\\b`,
    "i"
  ),
  // Intent: "let's move to" + platform
  new RegExp(
    `\\blet'?s?\\s+(?:move|talk|switch|chat|go)\\s+(?:to|on)\\s+(?:${PLATFORMS})\\b`,
    "i"
  ),
  // Intent: "contact me on/at/via"
  /\b(?:contact|reach)\s+me\s+(?:on|at|via)\b/i,
  // "give me your [platform]"
  new RegExp(
    `(?:give|gimme|share|send|drop)\\s+(?:me\\s+)?(?:your|ur)\\s+(?:${PLATFORMS})`,
    "i"
  ),
  // "what's your [platform]"
  new RegExp(
    `what(?:'?s|\\s+is)\\s+(?:your|ur)\\s+(?:${PLATFORMS})`,
    "i"
  ),
  // "your [platform] id/handle"
  new RegExp(
    `(?:your|ur)\\s+(?:${PLATFORMS})\\s+(?:id|handle|username)`,
    "i"
  ),
  // "hmu on [platform]"
  new RegExp(
    `(?:hit\\s+me\\s+up|hmu)\\s+on\\s+(?:${PLATFORMS})`,
    "i"
  ),
  // "find me on [platform]"
  new RegExp(
    `(?:find|follow)\\s+me\\s+on\\s+(?:${PLATFORMS})`,
    "i"
  ),
  // "connect on [platform]"
  new RegExp(
    `connect\\s+(?:with\\s+me\\s+)?on\\s+(?:${PLATFORMS})`,
    "i"
  ),
  // "your [platform]?"
  new RegExp(`(?:your|ur)\\s+(?:${PLATFORMS})\\s*\\??`, "i"),
  // Contact number/email requests
  /(?:give|gimme|share|send|drop)\s+(?:me\s+)?(?:your|ur)\s+(?:number|email)/i,
  /what(?:'?s|\s+is)\s+(?:your|ur)\s+(?:number|email)/i,
  /can\s+i\s+(?:get|have)\s+(?:your|ur)\s+(?:number|email)/i,
  /(?:send|share)\s+(?:me\s+)?(?:your|ur)\s+(?:number|email)/i,
];

const PHONE_REGEX =
  /(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{2,4}\)?[\s.-]?)?\d{3,}[\s.-]?\d{3,}/;

function containsContactInfo(content: string): boolean {
  // Preprocess: collapse spaced-out digit sequences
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

// ─── Spelled-out number detection (voice-specific) ──────────────────

const ENGLISH_NUMBERS: Record<string, string> = {
  zero: "0", oh: "0", o: "0",
  one: "1", two: "2", three: "3", four: "4", five: "5",
  six: "6", seven: "7", eight: "8", nine: "9",
};

const URDU_NUMBERS: Record<string, string> = {
  sifar: "0", sifr: "0",
  ek: "1", aik: "1",
  do: "2", doh: "2",
  teen: "3", tin: "3",
  char: "4", chaar: "4",
  panch: "5", paanch: "5",
  chhe: "6", che: "6", chay: "6",
  saat: "7", sat: "7",
  aath: "8", aat: "8",
  nau: "9", nao: "9",
};

const ALL_NUMBER_WORDS = { ...ENGLISH_NUMBERS, ...URDU_NUMBERS };

function detectSpelledOutNumbers(transcript: string): boolean {
  const lower = transcript.toLowerCase();
  const words = lower.split(/\s+/);

  // Reconstruct digit sequences from number words
  let digitBuffer = "";
  for (const word of words) {
    const digit = ALL_NUMBER_WORDS[word];
    if (digit) {
      digitBuffer += digit;
    } else {
      // If we accumulated 7+ digits, that's a phone number
      if (digitBuffer.length >= 7) return true;
      digitBuffer = "";
    }
  }
  // Check remaining buffer
  if (digitBuffer.length >= 7) return true;

  // Detect "at the rate" → @, "dot" → ., "slash slash" → //
  if (/\bat\s+the\s+rate\b/i.test(lower)) return true;
  if (/\bslash\s+slash\b/i.test(lower)) return true;

  return false;
}

// ─── AI Moderation Layer 1: OpenAI Moderation API (FREE) ─────────────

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

// ─── AI Moderation Layer 2: GPT-4o-mini contact info detection ───────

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

// ─── Whisper transcription ──────────────────────────────────────────

async function transcribeAudio(audioBlob: Blob): Promise<string | null> {
  const openaiKey = Deno.env.get("OPENAI_API_KEY");
  if (!openaiKey) {
    console.error("OPENAI_API_KEY not set");
    return null;
  }

  const formData = new FormData();
  formData.append("file", audioBlob, "audio.m4a");
  formData.append("model", "whisper-1");

  try {
    const response = await fetch(
      "https://api.openai.com/v1/audio/transcriptions",
      {
        method: "POST",
        headers: { Authorization: `Bearer ${openaiKey}` },
        body: formData,
      }
    );

    if (!response.ok) {
      const errText = await response.text();
      console.error("Whisper API error:", response.status, errText);
      return null;
    }

    const result = await response.json();
    return result.text ?? null;
  } catch (err) {
    console.error("Whisper transcription error:", err);
    return null;
  }
}

// ─── Main handler ───────────────────────────────────────────────────

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    const { storagePath, senderId, conversationId } = await req.json();

    if (!storagePath || !senderId || !conversationId) {
      return jsonResponse(
        { error: "storagePath, senderId, and conversationId are required" },
        400
      );
    }

    // 1. Download audio from storage
    const { data: audioData, error: downloadError } = await supabase.storage
      .from("voice-messages")
      .download(storagePath);

    if (downloadError || !audioData) {
      console.error("Audio download error:", downloadError);
      return jsonResponse({ allowed: false, reason: "download_failed" });
    }

    // 2. Transcribe with Whisper
    const transcript = await transcribeAudio(audioData);

    if (!transcript) {
      // Fail closed: if transcription fails, block the message
      console.log("Transcription failed — blocking message (fail closed)");
      return jsonResponse({ allowed: false, reason: "transcription_failed" });
    }

    console.log(`Transcript for ${storagePath}: "${transcript}"`);

    // 3. Check profanity
    if (containsProfanity(transcript)) {
      console.log("Profanity detected in voice message");
      return jsonResponse({
        allowed: false,
        reason: "profanity",
        transcript,
      });
    }

    // 4. Check contact info (text patterns)
    if (containsContactInfo(transcript)) {
      console.log("Contact info detected in voice message");
      return jsonResponse({
        allowed: false,
        reason: "contact_info",
        transcript,
      });
    }

    // 5. Check spelled-out numbers (voice-specific)
    if (detectSpelledOutNumbers(transcript)) {
      console.log("[moderate-voice] Layer 0: BLOCKED — spelled-out contact info");
      return jsonResponse({
        allowed: false,
        reason: "contact_info",
        transcript,
      });
    }

    console.log("[moderate-voice] Layer 0 (regex): all clear");

    // 6. Layer 1 — OpenAI Moderation API (FREE, multilingual profanity)
    console.log("[moderate-voice] Layer 1 (Moderation API) calling...");
    try {
      const modResult = await checkModerationApi(transcript);
      console.log("[moderate-voice] Layer 1 result:", JSON.stringify(modResult));
      if (modResult.flagged) {
        console.log("[moderate-voice] Layer 1: BLOCKED — flagged categories:", modResult.categories);
        return jsonResponse({
          allowed: false,
          reason: "profanity",
          transcript,
        });
      }
    } catch (err) {
      // Voice: fail closed on AI error
      console.error("[moderate-voice] Layer 1 ERROR (fail closed):", err);
      return jsonResponse({ allowed: false, reason: "moderation_error", transcript });
    }

    // 7. Layer 2 — GPT-4o-mini contact info analysis
    console.log("[moderate-voice] Layer 2 (GPT-4o-mini) calling...");
    try {
      const aiResult = await checkContactInfoAI(transcript);
      console.log("[moderate-voice] Layer 2 result:", JSON.stringify(aiResult));
      if (aiResult.blocked) {
        console.log("[moderate-voice] Layer 2: BLOCKED —", aiResult.reason);
        return jsonResponse({
          allowed: false,
          reason: "contact_info",
          transcript,
        });
      }
    } catch (err) {
      // Voice: fail closed on AI error
      console.error("[moderate-voice] Layer 2 ERROR (fail closed):", err);
      return jsonResponse({ allowed: false, reason: "moderation_error", transcript });
    }

    // 8. All clear
    console.log("[moderate-voice] Final decision: allowed=true — all layers passed");
    return jsonResponse({ allowed: true, transcript });
  } catch (err) {
    console.error("Unexpected error:", err);
    return jsonResponse({ allowed: false, reason: "server_error" });
  }
});
