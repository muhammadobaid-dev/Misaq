import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.8";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

// Labels that indicate an ID card or document — reject if any appear with confidence >= 80
const REJECTED_LABELS = [
  "Id Cards",
  "Driving License",
  "License",
  "Passport",
  "Document",
  "Text",
  "Credit Card",
  "License Plate",
];

// Minimum face area as fraction of image (Width * Height from BoundingBox).
// Real selfies: 0.10–0.60. ID card faces: 0.02–0.08.
const MIN_FACE_AREA = 0.04;

// Minimum CompareFaces similarity to accept a photo as the same person
const MIN_SELFIE_SIMILARITY = 90;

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
    "",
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

// ---------- Helpers ----------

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

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

// ---------- DetectFaces ----------

interface FaceBoundingBox {
  Width: number;
  Height: number;
  Left: number;
  Top: number;
}

interface FaceDetail {
  Confidence: number;
  BoundingBox: FaceBoundingBox;
}

interface DetectFacesResult {
  hasFace: boolean;
  confidence: number;
  faceCount: number;
  faceArea: number;
  boundingBox: FaceBoundingBox | null;
}

async function detectFaces(
  creds: AwsCreds,
  imageBytes: Uint8Array
): Promise<DetectFacesResult> {
  const body = JSON.stringify({
    Image: { Bytes: uint8ToBase64(imageBytes) },
    Attributes: ["DEFAULT"],
  });

  const url = `https://rekognition.${creds.region}.amazonaws.com`;
  const headers = {
    "Content-Type": "application/x-amz-json-1.1",
    "X-Amz-Target": "RekognitionService.DetectFaces",
  };

  const res = await signedFetch(creds, url, headers, body);

  if (!res.ok) {
    const errText = await res.text();
    console.error("[validate-photo] DetectFaces error:", res.status, errText);
    throw new Error(`DetectFaces failed: ${res.status}`);
  }

  const data = await res.json();
  const faceDetails: FaceDetail[] = data.FaceDetails ?? [];

  if (faceDetails.length === 0) {
    return { hasFace: false, confidence: 0, faceCount: 0, faceArea: 0, boundingBox: null };
  }

  // Use the highest-confidence face
  const topFace = faceDetails.reduce(
    (best, f) => (f.Confidence > best.Confidence ? f : best),
    faceDetails[0]
  );

  const bbox = topFace.BoundingBox;
  const faceArea = bbox.Width * bbox.Height;

  return {
    hasFace: topFace.Confidence >= 90,
    confidence: topFace.Confidence,
    faceCount: faceDetails.length,
    faceArea,
    boundingBox: bbox,
  };
}

// ---------- DetectLabels ----------

interface DetectedLabel {
  Name: string;
  Confidence: number;
}

async function detectLabels(
  creds: AwsCreds,
  imageBytes: Uint8Array
): Promise<DetectedLabel[]> {
  const body = JSON.stringify({
    Image: { Bytes: uint8ToBase64(imageBytes) },
    MaxLabels: 20,
    MinConfidence: 70,
  });

  const url = `https://rekognition.${creds.region}.amazonaws.com`;
  const headers = {
    "Content-Type": "application/x-amz-json-1.1",
    "X-Amz-Target": "RekognitionService.DetectLabels",
  };

  const res = await signedFetch(creds, url, headers, body);

  if (!res.ok) {
    const errText = await res.text();
    console.error("[validate-photo] DetectLabels error:", res.status, errText);
    throw new Error(`DetectLabels failed: ${res.status}`);
  }

  const data = await res.json();
  return (data.Labels ?? []).map((l: { Name: string; Confidence: number }) => ({
    Name: l.Name,
    Confidence: l.Confidence,
  }));
}

// ---------- CompareFaces ----------

interface CompareFacesResult {
  similarity: number;
  matched: boolean;
}

async function compareFaces(
  creds: AwsCreds,
  sourceBytes: Uint8Array,
  targetBytes: Uint8Array
): Promise<CompareFacesResult> {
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

  console.log("[validate-photo] CompareFaces request to:", url);
  const res = await signedFetch(creds, url, headers, body);

  if (!res.ok) {
    const errText = await res.text();
    console.error("[validate-photo] CompareFaces error:", res.status, errText);
    throw new Error(`CompareFaces failed: ${res.status} - ${errText}`);
  }

  const data = await res.json();
  const matches = data.FaceMatches ?? [];
  console.log("[validate-photo] CompareFaces FaceMatches:", matches.length);

  if (matches.length === 0) {
    return { similarity: 0, matched: false };
  }

  const topSimilarity: number = matches[0].Similarity ?? 0;
  console.log("[validate-photo] CompareFaces top similarity:", topSimilarity);

  return {
    similarity: topSimilarity,
    matched: topSimilarity >= MIN_SELFIE_SIMILARITY,
  };
}

// ---------- Main handler ----------

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const { photoUrl, userId } = await req.json();

    if (!photoUrl || typeof photoUrl !== "string") {
      return jsonResponse({ error: "photoUrl is required" }, 400);
    }
    if (!userId || typeof userId !== "string") {
      return jsonResponse({ error: "userId is required" }, 400);
    }

    // Get AWS credentials
    const accessKeyId = Deno.env.get("AWS_ACCESS_KEY_ID");
    const secretAccessKey = Deno.env.get("AWS_SECRET_ACCESS_KEY");
    const region = Deno.env.get("AWS_REGION") ?? "ap-southeast-1";

    if (!accessKeyId || !secretAccessKey) {
      console.error("[validate-photo] Missing AWS credentials");
      return jsonResponse({ error: "Server configuration error" }, 500);
    }

    const awsCreds: AwsCreds = { accessKeyId, secretAccessKey, region };

    // Create Supabase client to download the photo
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    // Download the photo from storage
    const storagePath = extractStoragePath(photoUrl, "profile-photos");
    console.log("[validate-photo] Downloading:", storagePath, "for user:", userId);

    const { data: photoBlob, error: downloadErr } = await supabase.storage
      .from("profile-photos")
      .download(storagePath);

    if (downloadErr || !photoBlob) {
      console.error("[validate-photo] Download error:", downloadErr);
      return jsonResponse({ error: "Could not download photo" }, 400);
    }

    const photoBytes = new Uint8Array(await photoBlob.arrayBuffer());
    console.log("[validate-photo] Photo size:", photoBytes.length, "bytes");

    // ── Check 1: DetectFaces ────────────────────────────────────
    const facesResult = await detectFaces(awsCreds, photoBytes);
    console.log("[validate-photo] DetectFaces result:", JSON.stringify(facesResult));

    if (!facesResult.hasFace) {
      console.log("[validate-photo] REJECTED: no face detected (confidence:", facesResult.confidence, ")");
      return jsonResponse({
        valid: false,
        reason: "No human face detected in this photo. Please upload a clear photo of your face.",
        confidence: facesResult.confidence,
        faceCount: facesResult.faceCount,
      });
    }

    // ── Check 2: Face area ratio ────────────────────────────────
    if (facesResult.faceArea < MIN_FACE_AREA) {
      console.log(
        "[validate-photo] REJECTED: face too small. faceArea:",
        facesResult.faceArea.toFixed(4),
        "boundingBox:", JSON.stringify(facesResult.boundingBox)
      );
      return jsonResponse({
        valid: false,
        reason: "Your face is too small in the photo. Please upload a clearer, closer photo of yourself.",
        faceArea: facesResult.faceArea,
      });
    }

    // ── Check 3: DetectLabels (ID card / document detection) ────
    const labels = await detectLabels(awsCreds, photoBytes);
    console.log("[validate-photo] DetectLabels top labels:", JSON.stringify(labels.slice(0, 10)));

    const rejectedLabel = labels.find(
      (l) => REJECTED_LABELS.some((r) => r.toLowerCase() === l.Name.toLowerCase()) && l.Confidence >= 80
    );

    if (rejectedLabel) {
      console.log(
        "[validate-photo] REJECTED: document/ID label detected. Label:",
        rejectedLabel.Name,
        "Confidence:", rejectedLabel.Confidence
      );
      return jsonResponse({
        valid: false,
        reason: "This looks like an ID card or document, not a selfie. Please upload a clear photo of your face.",
        rejectedLabel: rejectedLabel.Name,
        rejectedLabelConfidence: rejectedLabel.Confidence,
      });
    }

    // ── Check 4: CompareFaces against verified selfie ───────────
    // Try profiles first (matches), then walis (guardians)
    let selfiePath: string | null = null;

    const { data: profileRow, error: profileErr } = await supabase
      .from("profiles")
      .select("selfie_url")
      .eq("id", userId)
      .maybeSingle();

    if (profileErr) {
      console.error("[validate-photo] Failed to fetch profile for user:", userId, profileErr);
      return jsonResponse({ error: "Failed to look up user profile" }, 500);
    }

    if (profileRow?.selfie_url) {
      selfiePath = profileRow.selfie_url;
      console.log("[validate-photo] Found match selfie path:", selfiePath);
    } else {
      // No profile row or no selfie_url — check if this is a verified wali
      const { data: waliRow, error: waliErr } = await supabase
        .from("walis")
        .select("wali_auth_user_id, wali_verification_status")
        .eq("wali_auth_user_id", userId)
        .eq("status", "confirmed")
        .maybeSingle();

      if (waliErr) {
        console.error("[validate-photo] Failed to fetch wali row for user:", userId, waliErr);
        return jsonResponse({ error: "Failed to look up user record" }, 500);
      }

      if (waliRow && waliRow.wali_verification_status === "verified") {
        // Wali is verified — selfie file is at the standard path
        selfiePath = `verification-docs/${userId}/selfie.jpg`;
        console.log("[validate-photo] Found verified wali, constructed selfie path:", selfiePath);
      }
    }

    // If no selfie path after checking both tables → skip CompareFaces gracefully
    if (!selfiePath) {
      console.log("[validate-photo] No verified selfie for user", userId, "— skipping CompareFaces");
      return jsonResponse({
        valid: true,
        confidence: facesResult.confidence,
        faceCount: facesResult.faceCount,
        compareSkipped: true,
      });
    }

    // Download the verified selfie from storage
    // selfiePath format: "verification-docs/{userId}/selfie.jpg"
    const firstSlash = selfiePath.indexOf("/");
    if (firstSlash === -1) {
      console.error("[validate-photo] Malformed selfie_url:", selfiePath);
      return jsonResponse({ error: "Malformed selfie path on profile" }, 500);
    }
    const selfieBucket = selfiePath.substring(0, firstSlash);
    const selfieKey = selfiePath.substring(firstSlash + 1);

    console.log("[validate-photo] Downloading verified selfie from bucket:", selfieBucket, "key:", selfieKey);
    const { data: selfieBlob, error: selfieDownloadErr } = await supabase.storage
      .from(selfieBucket)
      .download(selfieKey);

    if (selfieDownloadErr || !selfieBlob) {
      console.error("[validate-photo] Failed to download verified selfie:", selfieDownloadErr);
      // Fail CLOSED: if we can't load the selfie, we can't verify the photo matches
      return jsonResponse({
        valid: false,
        reason: "Unable to verify this photo against your identity. Please try again or contact support.",
      });
    }

    const selfieBytes = new Uint8Array(await selfieBlob.arrayBuffer());
    console.log("[validate-photo] Verified selfie size:", selfieBytes.length, "bytes");

    // Compare the new photo against the verified selfie
    let compareResult: CompareFacesResult;
    try {
      compareResult = await compareFaces(awsCreds, selfieBytes, photoBytes);
    } catch (compareErr) {
      console.error("[validate-photo] CompareFaces call failed for user:", userId, compareErr);
      // Fail CLOSED on Rekognition errors
      return jsonResponse({ error: "Face comparison service unavailable. Please try again." }, 500);
    }

    console.log(
      "[validate-photo] CompareFaces for user", userId,
      "— similarity:", compareResult.similarity,
      "matched:", compareResult.matched
    );

    if (!compareResult.matched) {
      console.log(
        "[validate-photo] REJECTED: photo doesn't match verified selfie. User:", userId,
        "similarity:", compareResult.similarity
      );
      return jsonResponse({
        valid: false,
        reason: "This photo doesn't match your verified face. All your photos must be of you.",
        similarity: compareResult.similarity,
      });
    }

    // ── All 4 checks passed ────────────────────────────────────
    console.log(
      "[validate-photo] PASSED all checks. User:", userId,
      "confidence:", facesResult.confidence,
      "faceArea:", facesResult.faceArea.toFixed(4),
      "similarity:", compareResult.similarity
    );

    return jsonResponse({
      valid: true,
      confidence: facesResult.confidence,
      faceCount: facesResult.faceCount,
      similarity: compareResult.similarity,
    });
  } catch (err) {
    console.error("[validate-photo] Unexpected error:", err);
    return jsonResponse({ error: "Photo validation failed. Please try again." }, 500);
  }
});
