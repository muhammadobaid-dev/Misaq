// ---------- CORS ----------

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

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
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

// Suppress unused-export warnings for helper kept for parity with sibling functions
void uint8ToBase64;

// ---------- Handler ----------

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const { sessionId } = await req.json();
    if (!sessionId || typeof sessionId !== "string") {
      return new Response(
        JSON.stringify({ error: "Missing sessionId" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const awsAccessKeyId = Deno.env.get("AWS_ACCESS_KEY_ID");
    const awsSecretAccessKey = Deno.env.get("AWS_SECRET_ACCESS_KEY");
    // Face Liveness is NOT available in ap-southeast-1; default to us-east-1
    const livenessRegion = Deno.env.get("AWS_LIVENESS_REGION") ?? "us-east-1";

    if (!awsAccessKeyId || !awsSecretAccessKey) {
      throw new Error("Missing AWS credentials");
    }

    const creds: AwsCreds = {
      accessKeyId: awsAccessKeyId,
      secretAccessKey: awsSecretAccessKey,
      region: livenessRegion,
    };

    const body = JSON.stringify({ SessionId: sessionId });
    const url = `https://rekognition.${livenessRegion}.amazonaws.com`;
    const headers = {
      "Content-Type": "application/x-amz-json-1.1",
      "X-Amz-Target": "RekognitionService.GetFaceLivenessSessionResults",
    };

    const res = await signedFetch(creds, url, headers, body);

    if (!res.ok) {
      const errText = await res.text();
      console.error("[get-liveness-result] AWS error:", errText);
      return new Response(
        JSON.stringify({ error: "Failed to get liveness result" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const data = await res.json();
    console.log(
      "[get-liveness-result] Session:", sessionId,
      "Confidence:", data.Confidence,
      "Status:", data.Status
    );

    return new Response(
      JSON.stringify({
        confidence: data.Confidence,
        status: data.Status,
        // ReferenceImage is { Bytes: "<base64>" } when present — can be fed into CompareFaces later
        referenceImage: data.ReferenceImage ?? null,
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("[get-liveness-result] Error:", message);
    return new Response(
      JSON.stringify({ error: message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
