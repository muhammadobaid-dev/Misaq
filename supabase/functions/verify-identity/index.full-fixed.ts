import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.8";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

// ---------- AWS SigV4 signing (manual, no external deps) ----------

interface AwsCreds {
  accessKeyId: string;
  secretAccessKey: string;
  region: string;
}

function hexEncode(buf: ArrayBuffer): string {
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function hmacSha256(key: ArrayBuffer | Uint8Array, data: string): Promise<ArrayBuffer> {
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    key,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  return crypto.subtle.sign("HMAC", cryptoKey, new TextEncoder().encode(data));
}

async function sha256Hex(data: string): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(data));
  return hexEncode(hash);
}

async function getSigningKey(
  secretKey: string,
  dateStamp: string,
  region: string,
  service: string
): Promise<ArrayBuffer> {
  const kDate = await hmacSha256(new TextEncoder().encode("AWS4" + secretKey), dateStamp);
  const kRegion = await hmacSha256(kDate, region);
  const kService = await hmacSha256(kRegion, service);
  return hmacSha256(kService, "aws4_request");
}

async function signedFetch(
  creds: AwsCreds,
  url: string,
  headers: Record<string, string>,
  body: string
): Promise<Response> {
  const service = "rekognition";
  const parsedUrl = new URL(url);
  const host = parsedUrl.hostname;
  const path = parsedUrl.pathname || "/";

  const now = new Date();
  const amzDate = now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const dateStamp = amzDate.slice(0, 8);

  const payloadHash = await sha256Hex(body);

  const signedHeaderKeys = ["content-type", "host", "x-amz-date", "x-amz-target"];
  // Normalize all header keys to lowercase for canonical header construction
  const allHeaders: Record<string, string> = { host, "x-amz-date": amzDate };
  for (const [k, v] of Object.entries(headers)) {
    allHeaders[k.toLowerCase()] = v;
  }

  const canonicalHeaders = signedHeaderKeys
    .map((k) => `${k}:${allHeaders[k].trim()}`)
    .join("\n") + "\n";

  const signedHeaders = signedHeaderKeys.join(";");

  const canonicalRequest = [
    "POST",
    path,
    "", // no query string
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join("\n");

  const credentialScope = `${dateStamp}/${creds.region}/${service}/aws4_request`;
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    await sha256Hex(canonicalRequest),
  ].join("\n");

  const signingKey = await getSigningKey(creds.secretAccessKey, dateStamp, creds.region, service);
  const signature = hexEncode(await hmacSha256(signingKey, stringToSign));

  const authorization =
    `AWS4-HMAC-SHA256 Credential=${creds.accessKeyId}/${credentialScope}, ` +
    `SignedHeaders=${signedHeaders}, Signature=${signature}`;

  return fetch(url, {
    method: "POST",
    headers: {
      ...headers,
      "x-amz-date": amzDate,
      Authorization: authorization,
    },
    body,
  });
}

// ---------- AWS Rekognition helpers ----------

async function compareFaces(
  creds: AwsCreds,
  sourceBytes: Uint8Array,
  targetBytes: Uint8Array
): Promise<number> {
  const body = JSON.stringify({
    SourceImage: { Bytes: uint8ToBase64(sourceBytes) },
    TargetImage: { Bytes: uint8ToBase64(targetBytes) },
    SimilarityThreshold: 50,
  });

  const url = `https://rekognition.${creds.region}.amazonaws.com`;
  const headers = {
    "Content-Type": "application/x-amz-json-1.1",
    "X-Amz-Target": "RekognitionService.CompareFaces",
  };

  const res = await signedFetch(creds, url, headers, body);

  if (!res.ok) {
    const errText = await res.text();
    console.error("CompareFaces error:", errText);
    if (errText.includes("no faces") || errText.includes("InvalidParameterException")) {
      return 0;
    }
    throw new Error(`CompareFaces failed: ${res.status}`);
  }

  const data = await res.json();
  const matches = data.FaceMatches ?? [];
  return matches.length > 0 ? matches[0].Similarity : 0;
}

async function detectText(
  creds: AwsCreds,
  imageBytes: Uint8Array
): Promise<string[]> {
  const body = JSON.stringify({
    Image: { Bytes: uint8ToBase64(imageBytes) },
  });

  const url = `https://rekognition.${creds.region}.amazonaws.com`;
  const headers = {
    "Content-Type": "application/x-amz-json-1.1",
    "X-Amz-Target": "RekognitionService.DetectText",
  };

  const res = await signedFetch(creds, url, headers, body);

  if (!res.ok) {
    const errText = await res.text();
    console.error("DetectText error:", errText);
    throw new Error(`DetectText failed: ${res.status}`);
  }

  const data = await res.json();
  const detections = data.TextDetections ?? [];
  return detections
    .filter((d: { Type: string }) => d.Type === "LINE")
    .map((d: { DetectedText: string }) => d.DetectedText);
}

// ---------- Matching helpers ----------

function nameMatches(fullName: string, detectedLines: string[]): boolean {
  const firstName = fullName.trim().split(/\s+/)[0].toLowerCase();
  if (firstName.length < 2) return false;

  const allText = detectedLines.join(" ").toLowerCase();
  return allText.includes(firstName);
}

function dobMatches(dob: string, detectedLines: string[]): boolean {
  // dob is stored as YYYY-MM-DD
  const [year, month, day] = dob.split("-");
  if (!year || !month || !day) return false;

  const dd = day.padStart(2, "0");
  const mm = month.padStart(2, "0");
  const yyyy = year;

  // Generate multiple format variations
  const formats = [
    `${dd}/${mm}/${yyyy}`,
    `${mm}/${dd}/${yyyy}`,
    `${yyyy}-${mm}-${dd}`,
    `${dd}-${mm}-${yyyy}`,
    `${mm}-${dd}-${yyyy}`,
    `${dd}.${mm}.${yyyy}`,
    `${mm}.${dd}.${yyyy}`,
  ];

  // Also add month name variants
  const monthNames = [
    "", "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
  ];
  const monthShort = [
    "", "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
  ];
  const monthIdx = parseInt(month, 10);
  if (monthIdx >= 1 && monthIdx <= 12) {
    formats.push(`${monthNames[monthIdx]} ${parseInt(dd, 10)}, ${yyyy}`);
    formats.push(`${parseInt(dd, 10)} ${monthNames[monthIdx]} ${yyyy}`);
    formats.push(`${monthShort[monthIdx]} ${parseInt(dd, 10)}, ${yyyy}`);
    formats.push(`${parseInt(dd, 10)} ${monthShort[monthIdx]} ${yyyy}`);
  }

  const allText = detectedLines.join(" ");
  return formats.some((fmt) => allText.includes(fmt));
}

// ---------- Utility ----------

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function extractStoragePath(publicUrl: string, bucket: string): string {
  const marker = `${bucket}/`;
  const idx = publicUrl.indexOf(marker);
  if (idx === -1) {
    throw new Error(`Could not extract path from URL for bucket ${bucket}`);
  }
  return publicUrl.substring(idx + marker.length);
}

// ---------- Main handler ----------

Deno.serve(async (req: Request) => {
  console.log("[verify-identity] Function invoked:", req.method, req.url);

  // Handle CORS preflight
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    console.log("[verify-identity] Parsing request body...");
    const { userId } = await req.json();
    if (!userId) {
      return new Response(
        JSON.stringify({ error: "userId is required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    console.log("[verify-identity] userId:", userId);

    // Initialize clients
    console.log("[verify-identity] Initializing Supabase client...");
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!supabaseUrl || !supabaseServiceKey) {
      throw new Error(
        `Missing Supabase env vars: URL=${!!supabaseUrl}, SERVICE_KEY=${!!supabaseServiceKey}`
      );
    }

    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    console.log("[verify-identity] Initializing AWS credentials...");
    const awsRegion = Deno.env.get("AWS_REGION") ?? "ap-southeast-1";
    const awsAccessKeyId = Deno.env.get("AWS_ACCESS_KEY_ID");
    const awsSecretAccessKey = Deno.env.get("AWS_SECRET_ACCESS_KEY");

    if (!awsAccessKeyId || !awsSecretAccessKey) {
      throw new Error(
        `Missing AWS env vars: ACCESS_KEY=${!!awsAccessKeyId}, SECRET_KEY=${!!awsSecretAccessKey}`
      );
    }

    const awsCreds: AwsCreds = {
      accessKeyId: awsAccessKeyId,
      secretAccessKey: awsSecretAccessKey,
      region: awsRegion,
    };

    // 1. Fetch profile
    console.log("[verify-identity] Fetching profile...");
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("full_name, date_of_birth, photo_urls")
      .eq("id", userId)
      .single();

    if (profileError || !profile) {
      throw new Error(`Profile not found: ${profileError?.message ?? "no data"}`);
    }

    if (!profile.photo_urls?.length) {
      throw new Error("No profile photos found. Upload a photo first.");
    }
    console.log("[verify-identity] Profile fetched, photos:", profile.photo_urls.length);

    // 2. Download selfie
    console.log("[verify-identity] Downloading selfie...");
    const { data: selfieBlob, error: selfieErr } = await supabase.storage
      .from("verification-docs")
      .download(`${userId}/selfie.jpg`);

    if (selfieErr || !selfieBlob) {
      throw new Error(`Selfie not found: ${selfieErr?.message ?? "no data"}`);
    }

    const selfieBytes = new Uint8Array(await selfieBlob.arrayBuffer());
    console.log("[verify-identity] Selfie downloaded, size:", selfieBytes.length);

    // 3. Download first profile photo
    console.log("[verify-identity] Downloading profile photo...");
    const profilePhotoPath = extractStoragePath(profile.photo_urls[0], "profile-photos");
    const { data: profilePhotoBlob, error: profilePhotoErr } = await supabase.storage
      .from("profile-photos")
      .download(profilePhotoPath);

    if (profilePhotoErr || !profilePhotoBlob) {
      throw new Error(`Profile photo not found: ${profilePhotoErr?.message ?? "no data"}`);
    }

    const profilePhotoBytes = new Uint8Array(await profilePhotoBlob.arrayBuffer());
    console.log("[verify-identity] Profile photo downloaded, size:", profilePhotoBytes.length);

    // 4. Compare faces: selfie vs profile photo
    console.log("[verify-identity] Comparing faces...");
    let faceScore = 0;
    try {
      faceScore = await compareFaces(awsCreds, selfieBytes, profilePhotoBytes);
    } catch (e) {
      console.error("[verify-identity] Face comparison error:", e);
      faceScore = -1;
    }
    console.log("[verify-identity] Face score:", faceScore);

    // 5. Download ID document and extract text
    console.log("[verify-identity] Downloading ID document...");
    const { data: idBlob, error: idErr } = await supabase.storage
      .from("verification-docs")
      .download(`${userId}/id-document.jpg`);

    if (idErr || !idBlob) {
      throw new Error(`ID document not found: ${idErr?.message ?? "no data"}`);
    }

    const idBytes = new Uint8Array(await idBlob.arrayBuffer());
    console.log("[verify-identity] ID document downloaded, size:", idBytes.length);

    console.log("[verify-identity] Detecting text on ID...");
    let detectedLines: string[] = [];
    try {
      detectedLines = await detectText(awsCreds, idBytes);
    } catch (e) {
      console.error("[verify-identity] Text detection error:", e);
    }
    console.log("[verify-identity] Detected lines:", detectedLines.length);

    // 6. Match name and DOB
    const hasName = profile.full_name
      ? nameMatches(profile.full_name, detectedLines)
      : false;

    const hasDob = profile.date_of_birth
      ? dobMatches(profile.date_of_birth, detectedLines)
      : false;
    console.log("[verify-identity] Name match:", hasName, "DOB match:", hasDob);

    // 7. Determine result
    let status: string;
    let rejectionReason: string | undefined;

    if (faceScore === -1) {
      status = "pending_review";
      rejectionReason = "Face comparison could not be completed. Manual review required.";
    } else if (faceScore >= 80 && hasName) {
      status = "verified";
    } else if (faceScore >= 60) {
      status = "pending_review";
      rejectionReason = "Face match confidence is moderate. Manual review required.";
    } else if (faceScore < 60) {
      status = "rejected";
      const reasons: string[] = [];
      if (faceScore < 60) reasons.push("Face in selfie does not match profile photo");
      if (!hasName) reasons.push("Name on ID does not match profile name");
      rejectionReason = reasons.join(". ") + ".";
    } else {
      status = "pending_review";
    }

    // 8. Update profile
    console.log("[verify-identity] Updating profile, status:", status);
    const { error: updateError } = await supabase
      .from("profiles")
      .update({
        verification_status: status,
        selfie_url: `verification-docs/${userId}/selfie.jpg`,
        id_document_url: `verification-docs/${userId}/id-document.jpg`,
      })
      .eq("id", userId);

    if (updateError) {
      console.error("[verify-identity] Profile update error:", updateError);
      throw new Error("Failed to update verification status.");
    }

    const result = {
      status,
      score: faceScore,
      rejectionReason,
      nameMatch: hasName,
      dobMatch: hasDob,
    };

    console.log("[verify-identity] Done:", result);

    return new Response(JSON.stringify(result), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const stack = error instanceof Error ? error.stack : undefined;
    console.error("[verify-identity] FATAL:", message, stack);
    return new Response(
      JSON.stringify({
        error: message,
        status: "error",
      }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  }
});
