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

// ---------- AWS Rekognition helpers ----------

interface CompareFacesResult {
  score: number;
  error?: string;
  errorType?: "no_face_source" | "no_face_target" | "low_quality" | "api_error";
}

async function compareFaces(
  creds: AwsCreds,
  sourceBytes: Uint8Array,
  targetBytes: Uint8Array
): Promise<CompareFacesResult> {
  console.log("[compareFaces] Called with source:", sourceBytes.length, "bytes, target:", targetBytes.length, "bytes");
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

  console.log("[compareFaces] Sending request to:", url);
  const res = await signedFetch(creds, url, headers, body);
  console.log("[compareFaces] Response status:", res.status, res.statusText);

  if (!res.ok) {
    const errText = await res.text();
    console.error("[compareFaces] ERROR response body:", errText);

    if (errText.includes("InvalidParameterException")) {
      if (errText.toLowerCase().includes("source")) {
        return { score: 0, error: "No face detected in your selfie. Please retake with good lighting and your face clearly visible.", errorType: "no_face_source" };
      }
      if (errText.toLowerCase().includes("target")) {
        return { score: 0, error: "No face detected in the target photo. Please upload a clearer photo.", errorType: "no_face_target" };
      }
      return { score: 0, error: "No face detected in one of your photos. Please retake with good lighting and your face clearly visible.", errorType: "no_face_source" };
    }
    throw new Error(`CompareFaces failed: ${res.status} - ${errText}`);
  }

  const data = await res.json();
  console.log("[compareFaces] FULL response body:", JSON.stringify(data));
  const matches = data.FaceMatches ?? [];
  const unmatchedFaces = data.UnmatchedFaces ?? [];
  console.log("[compareFaces] FaceMatches count:", matches.length, "UnmatchedFaces count:", unmatchedFaces.length);

  if (data.SourceImageFace) {
    console.log("[compareFaces] Source face confidence:", data.SourceImageFace.Confidence);
    if (data.SourceImageFace.Confidence < 90) {
      return { score: 0, error: "Your selfie photo quality is too low. Please retake in better lighting.", errorType: "low_quality" };
    }
  }

  if (matches.length > 0) {
    console.log("[compareFaces] Top match similarity:", matches[0].Similarity);
    if (matches[0].Face?.Confidence && matches[0].Face.Confidence < 90) {
      console.log("[compareFaces] Target face confidence too low:", matches[0].Face.Confidence);
      return { score: matches[0].Similarity, error: "The photo quality is too low for reliable comparison. Please use a clearer photo.", errorType: "low_quality" };
    }
  }

  const score = matches.length > 0 ? matches[0].Similarity : 0;
  console.log("[compareFaces] Returning score:", score);
  return { score };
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

// ---------- Face collection helpers (duplicate prevention) ----------

interface SearchFacesResult {
  duplicateFound: boolean;
  matchedExternalId: string | null;
  matchedFaceId: string | null;
  similarity: number | null;
}

async function searchFacesByImage(
  creds: AwsCreds,
  imageBytes: Uint8Array,
  collectionId: string,
  excludeUserId: string,
): Promise<SearchFacesResult> {
  const body = JSON.stringify({
    CollectionId: collectionId,
    Image: { Bytes: uint8ToBase64(imageBytes) },
    MaxFaces: 1,
    FaceMatchThreshold: 95,
  });

  const url = `https://rekognition.${creds.region}.amazonaws.com`;
  const headers = {
    "Content-Type": "application/x-amz-json-1.1",
    "X-Amz-Target": "RekognitionService.SearchFacesByImage",
  };

  console.log("[searchFaces] Searching collection:", collectionId);
  const res = await signedFetch(creds, url, headers, body);

  if (!res.ok) {
    const errText = await res.text();
    console.error("[searchFaces] Error:", res.status, errText);
    // InvalidParameterException = no face in image; shouldn't happen after Stage 3 but handle gracefully
    if (errText.includes("InvalidParameterException")) {
      console.log("[searchFaces] No face in image — treating as no duplicate");
      return { duplicateFound: false, matchedExternalId: null, matchedFaceId: null, similarity: null };
    }
    throw new Error(`SearchFacesByImage failed: ${res.status} - ${errText}`);
  }

  const data = await res.json();
  const matches = data.FaceMatches ?? [];
  console.log("[searchFaces] FaceMatches:", matches.length);

  for (const match of matches) {
    const externalId: string = match.Face?.ExternalImageId ?? "";
    const similarity: number = match.Similarity ?? 0;
    // Extract userId: format is "role_userId", split on first underscore
    const underscoreIdx = externalId.indexOf("_");
    const matchedUserId = underscoreIdx >= 0 ? externalId.substring(underscoreIdx + 1) : externalId;

    if (matchedUserId === excludeUserId) {
      console.log("[searchFaces] Skipping self-match:", externalId, "similarity:", similarity);
      continue;
    }

    console.log("[searchFaces] Duplicate found:", externalId, "similarity:", similarity);
    return {
      duplicateFound: true,
      matchedExternalId: externalId,
      matchedFaceId: match.Face?.FaceId ?? null,
      similarity,
    };
  }

  return { duplicateFound: false, matchedExternalId: null, matchedFaceId: null, similarity: null };
}

interface IndexFaceResult {
  faceId: string | null;
}

async function indexFace(
  creds: AwsCreds,
  imageBytes: Uint8Array,
  externalImageId: string,
  collectionId: string,
): Promise<IndexFaceResult> {
  const body = JSON.stringify({
    CollectionId: collectionId,
    Image: { Bytes: uint8ToBase64(imageBytes) },
    ExternalImageId: externalImageId,
    DetectionAttributes: [],
    MaxFaces: 1,
    QualityFilter: "AUTO",
  });

  const url = `https://rekognition.${creds.region}.amazonaws.com`;
  const headers = {
    "Content-Type": "application/x-amz-json-1.1",
    "X-Amz-Target": "RekognitionService.IndexFaces",
  };

  console.log("[indexFace] Indexing face:", externalImageId, "in collection:", collectionId);
  const res = await signedFetch(creds, url, headers, body);

  if (!res.ok) {
    const errText = await res.text();
    console.error("[indexFace] Error:", res.status, errText);
    throw new Error(`IndexFaces failed: ${res.status} - ${errText}`);
  }

  const data = await res.json();
  const faceId = data.FaceRecords?.[0]?.Face?.FaceId ?? null;
  console.log("[indexFace] Indexed faceId:", faceId);
  return { faceId };
}

// ---------- Name matching (strict exact-match) ----------

function namesMatch(formName: string, idName: string): boolean {
  const normalize = (s: string) =>
    s.toLowerCase()
     .replace(/[^a-z\s]/g, "")
     .replace(/\s+/g, " ")
     .trim();

  const formNormalized = normalize(formName);
  const idNormalized = normalize(idName);

  if (!formNormalized || !idNormalized) return false;

  const formWords = formNormalized.split(" ").filter((w) => w.length > 0);
  const idWords = idNormalized.split(" ").filter((w) => w.length > 0);

  if (formWords.length === 0 || idWords.length === 0) return false;

  // Every word the user typed in the form must appear EXACTLY in the ID name.
  // Typing less than the full ID is OK (e.g. "Abdullah" when ID has "Muhammad Abdullah Khan").
  // Typing MORE than the ID is NOT OK (e.g. adding a word not on the ID).
  // No fuzzy matching, no equivalents, no Levenshtein tolerance.
  const allFormWordsInId = formWords.every((fw) => idWords.includes(fw));

  return allFormWordsInId;
}

function nameMatchesFromOcr(fullName: string, detectedLines: string[]): boolean {
  if (!fullName || detectedLines.length === 0) return false;

  const allIdText = detectedLines.join(" ");
  console.log(`[nameMatch] Profile name: "${fullName}"`);
  console.log(`[nameMatch] ID text (joined): "${allIdText}"`);

  const result = namesMatch(fullName, allIdText);
  console.log(`[nameMatch] Strict match result: ${result}`);
  return result;
}

// ---------- Document authenticity check ----------

interface AuthenticityResult {
  score: number;
  details: string[];
}

function checkDocumentAuthenticity(detectedLines: string[]): AuthenticityResult {
  const allText = detectedLines.join(" ").toUpperCase();
  const rawText = detectedLines.join(" ");
  const details: string[] = [];
  let score = 0;

  // Check 1: Country name keywords
  const countryKeywords = [
    "PAKISTAN", "UNITED KINGDOM", "UNITED STATES", "INDIA", "BANGLADESH",
    "SAUDI", "EMIRATES", "CANADA", "AUSTRALIA", "MALAYSIA", "INDONESIA",
    "TURKEY", "EGYPT", "JORDAN", "IRAQ", "IRAN", "AFGHANISTAN", "NIGERIA",
    "SOUTH AFRICA", "FRANCE", "GERMANY", "SPAIN", "ITALY", "REPUBLIC",
    "GOVERNMENT", "KINGDOM",
  ];
  const foundCountryKw = countryKeywords.find((kw) => allText.includes(kw));
  if (foundCountryKw) {
    score++;
    details.push(`Country keyword found: "${foundCountryKw}"`);
  } else {
    details.push("No country keyword found");
  }

  // Check 2: ID type keywords
  const idTypeKeywords = [
    "IDENTITY", "PASSPORT", "LICENSE", "LICENCE", "DRIVER", "NATIONAL",
    "CITIZEN", "CARD", "ID CARD", "CNIC", "NADRA", "IDENTIFICATION",
  ];
  const foundIdKw = idTypeKeywords.find((kw) => allText.includes(kw));
  if (foundIdKw) {
    score++;
    details.push(`ID type keyword found: "${foundIdKw}"`);
  } else {
    details.push("No ID type keyword found");
  }

  // Check 3: Date patterns (IDs always have dates)
  const datePattern = /\d{1,2}[.\-\/\s]\d{1,2}[.\-\/\s]\d{2,4}/;
  const monthNameDate = /\d{1,2}\s+(?:JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)[A-Z]*\s+\d{4}/i;
  if (datePattern.test(allText) || monthNameDate.test(rawText)) {
    score++;
    details.push("Date pattern found");
  } else {
    details.push("No date pattern found");
  }

  // Check 4: ID number patterns (long digit sequences)
  const numberPattern = /\d[\d\s\-]{7,}\d/;
  if (numberPattern.test(rawText)) {
    score++;
    details.push("ID number pattern found");
  } else {
    details.push("No ID number pattern found");
  }

  // Check 5: Minimum 5 lines of detected text
  if (detectedLines.length >= 5) {
    score++;
    details.push(`${detectedLines.length} text lines detected (>= 5)`);
  } else {
    details.push(`Only ${detectedLines.length} text lines detected (< 5)`);
  }

  // Bonus: Urdu/Arabic Unicode characters
  const urduPattern = /[\u0600-\u06FF]/;
  if (urduPattern.test(rawText)) {
    details.push("Urdu/Arabic script detected (bonus)");
    if (score < 5) score++;
  }

  console.log(`[documentAuth] Document authenticity score: ${score}/5`);
  for (const detail of details) {
    console.log(`[documentAuth]   - ${detail}`);
  }

  return { score, details };
}

// ---------- Country ISO extraction from OCR ----------

const COUNTRY_NAME_TO_ISO: Record<string, string> = {
  'PAKISTAN': 'PK',
  'ISLAMIC REPUBLIC OF PAKISTAN': 'PK',
  'UNITED KINGDOM': 'GB',
  'GREAT BRITAIN': 'GB',
  'UNITED STATES': 'US',
  'UNITED STATES OF AMERICA': 'US',
  'INDIA': 'IN',
  'BANGLADESH': 'BD',
  'CANADA': 'CA',
  'AUSTRALIA': 'AU',
  'SAUDI ARABIA': 'SA',
  'KINGDOM OF SAUDI ARABIA': 'SA',
  'UNITED ARAB EMIRATES': 'AE',
  'MALAYSIA': 'MY',
  'INDONESIA': 'ID',
  'TURKEY': 'TR',
  'REPUBLIC OF TURKEY': 'TR',
  'TURKIYE': 'TR',
  'TÜRKIYE': 'TR',
  'EGYPT': 'EG',
  'NIGERIA': 'NG',
  'SOUTH AFRICA': 'ZA',
  'FRANCE': 'FR',
  'GERMANY': 'DE',
  'NETHERLANDS': 'NL',
  'SWEDEN': 'SE',
  'NORWAY': 'NO',
  'DENMARK': 'DK',
  'JORDAN': 'JO',
  'IRAQ': 'IQ',
  'IRAN': 'IR',
  'MOROCCO': 'MA',
  'TUNISIA': 'TN',
  'ALGERIA': 'DZ',
  'LEBANON': 'LB',
  'SYRIA': 'SY',
  'KUWAIT': 'KW',
  'QATAR': 'QA',
  'BAHRAIN': 'BH',
  'OMAN': 'OM',
  'YEMEN': 'YE',
  'SOMALIA': 'SO',
  'SUDAN': 'SD',
  'LIBYA': 'LY',
  'AFGHANISTAN': 'AF',
  'KENYA': 'KE',
  'TANZANIA': 'TZ',
  'UGANDA': 'UG',
  'GHANA': 'GH',
  'SENEGAL': 'SN',
  'MALI': 'ML',
  'NEW ZEALAND': 'NZ',
  'SINGAPORE': 'SG',
  'JAPAN': 'JP',
  'CHINA': 'CN',
  'SOUTH KOREA': 'KR',
  'REPUBLIC OF KOREA': 'KR',
  'PHILIPPINES': 'PH',
  'THAILAND': 'TH',
  'VIETNAM': 'VN',
  'MYANMAR': 'MM',
  'SRI LANKA': 'LK',
  'NEPAL': 'NP',
  'BRUNEI': 'BN',
  'MALDIVES': 'MV',
};

// Sorted by length descending — match "UNITED STATES OF AMERICA" before "UNITED STATES"
const COUNTRY_KEYS_SORTED = Object.keys(COUNTRY_NAME_TO_ISO).sort((a, b) => b.length - a.length);

function extractCountryIso(detectedLines: string[]): string | null {
  const allText = detectedLines.join(' ').toUpperCase();
  for (const name of COUNTRY_KEYS_SORTED) {
    if (allText.includes(name)) {
      const iso = COUNTRY_NAME_TO_ISO[name];
      console.log(`[extractCountryIso] Matched "${name}" → ${iso}`);
      return iso;
    }
  }
  console.log('[extractCountryIso] No country matched in OCR text');
  return null;
}

// ---------- Date extraction from ID ----------

interface ParsedDate {
  year: number;
  month: number;
  day: number;
  raw: string;
}

const MONTH_NAME_MAP: Record<string, number> = {
  JAN: 1, JANUARY: 1,
  FEB: 2, FEBRUARY: 2,
  MAR: 3, MARCH: 3,
  APR: 4, APRIL: 4,
  MAY: 5,
  JUN: 6, JUNE: 6,
  JUL: 7, JULY: 7,
  AUG: 8, AUGUST: 8,
  SEP: 9, SEPTEMBER: 9, SEPT: 9,
  OCT: 10, OCTOBER: 10,
  NOV: 11, NOVEMBER: 11,
  DEC: 12, DECEMBER: 12,
};

function extractDatesFromId(detectedLines: string[]): ParsedDate[] {
  const allText = detectedLines.join(" ");
  const dates: ParsedDate[] = [];
  const seen = new Set<string>();

  function addDate(year: number, month: number, day: number, raw: string) {
    if (year < 1900 || year > 2100) return;
    if (month < 1 || month > 12) return;
    if (day < 1 || day > 31) return;
    const key = `${year}-${month}-${day}`;
    if (!seen.has(key)) {
      seen.add(key);
      dates.push({ year, month, day, raw });
    }
  }

  // Pattern 1: DD.MM.YYYY, DD/MM/YYYY, DD-MM-YYYY (and MM/DD/YYYY variant)
  const numericPattern = /(\d{1,2})[.\-\/](\d{1,2})[.\-\/](\d{4})/g;
  let match;
  while ((match = numericPattern.exec(allText)) !== null) {
    const [raw, p1, p2, p3] = match;
    const n1 = parseInt(p1, 10);
    const n2 = parseInt(p2, 10);
    const year = parseInt(p3, 10);

    // DD/MM/YYYY (most common internationally)
    if (n1 >= 1 && n1 <= 31 && n2 >= 1 && n2 <= 12) {
      addDate(year, n2, n1, raw);
    }
    // MM/DD/YYYY (US format)
    if (n1 >= 1 && n1 <= 12 && n2 >= 1 && n2 <= 31) {
      addDate(year, n1, n2, raw);
    }
  }

  // Pattern 2: YYYY-MM-DD (ISO format)
  const isoPattern = /(\d{4})-(\d{1,2})-(\d{1,2})/g;
  while ((match = isoPattern.exec(allText)) !== null) {
    const [raw, p1, p2, p3] = match;
    const year = parseInt(p1, 10);
    const month = parseInt(p2, 10);
    const day = parseInt(p3, 10);
    addDate(year, month, day, raw);
  }

  // Pattern 3: DD MMM YYYY or DD MMMM YYYY (passport format)
  const monthNamePattern = /(\d{1,2})\s+(JAN(?:UARY)?|FEB(?:RUARY)?|MAR(?:CH)?|APR(?:IL)?|MAY|JUN(?:E)?|JUL(?:Y)?|AUG(?:UST)?|SEP(?:T(?:EMBER)?)?|OCT(?:OBER)?|NOV(?:EMBER)?|DEC(?:EMBER)?)\s+(\d{4})/gi;
  while ((match = monthNamePattern.exec(allText)) !== null) {
    const [raw, dayStr, monthStr, yearStr] = match;
    const day = parseInt(dayStr, 10);
    const monthNum = MONTH_NAME_MAP[monthStr.toUpperCase()];
    const year = parseInt(yearStr, 10);
    if (monthNum) {
      addDate(year, monthNum, day, raw);
    }
  }

  // Pattern 4: MMM DD, YYYY (e.g. "Jul 07, 2000")
  const monthFirstPattern = /(JAN(?:UARY)?|FEB(?:RUARY)?|MAR(?:CH)?|APR(?:IL)?|MAY|JUN(?:E)?|JUL(?:Y)?|AUG(?:UST)?|SEP(?:T(?:EMBER)?)?|OCT(?:OBER)?|NOV(?:EMBER)?|DEC(?:EMBER)?)\s+(\d{1,2}),?\s+(\d{4})/gi;
  while ((match = monthFirstPattern.exec(allText)) !== null) {
    const [raw, monthStr, dayStr, yearStr] = match;
    const day = parseInt(dayStr, 10);
    const monthNum = MONTH_NAME_MAP[monthStr.toUpperCase()];
    const year = parseInt(yearStr, 10);
    if (monthNum) {
      addDate(year, monthNum, day, raw);
    }
  }

  // Pattern 5: DD MM YYYY (space-separated, common in OCR output)
  const spaceDatePattern = /(?<!\d)(\d{1,2})\s+(\d{1,2})\s+(\d{4})(?!\d)/g;
  while ((match = spaceDatePattern.exec(allText)) !== null) {
    const [raw, p1, p2, p3] = match;
    const n1 = parseInt(p1, 10);
    const n2 = parseInt(p2, 10);
    const year = parseInt(p3, 10);
    // DD MM YYYY
    if (n1 >= 1 && n1 <= 31 && n2 >= 1 && n2 <= 12) {
      addDate(year, n2, n1, raw);
    }
    // MM DD YYYY
    if (n1 >= 1 && n1 <= 12 && n2 >= 1 && n2 <= 31) {
      addDate(year, n1, n2, raw);
    }
  }

  console.log(`[extractDates] Found ${dates.length} date(s) in ID text:`);
  for (const d of dates) {
    console.log(`[extractDates]   ${d.year}-${String(d.month).padStart(2, "0")}-${String(d.day).padStart(2, "0")} (raw: "${d.raw}")`);
  }

  return dates;
}

function calculateAge(year: number, month: number, day: number): number {
  const today = new Date();
  let age = today.getFullYear() - year;
  const monthDiff = (today.getMonth() + 1) - month;
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < day)) {
    age--;
  }
  return age;
}

function getPlausibleBirthDates(dates: ParsedDate[]): ParsedDate[] {
  return dates.filter((d) => {
    const age = calculateAge(d.year, d.month, d.day);
    return age >= 13 && age <= 120;
  });
}

function checkAgeFromDates(birthDates: ParsedDate[]): { allOver18: boolean; youngestAge: number | null } {
  if (birthDates.length === 0) return { allOver18: true, youngestAge: null };

  let youngestAge: number | null = null;
  let allOver18 = true;

  for (const d of birthDates) {
    const age = calculateAge(d.year, d.month, d.day);
    console.log(`[ageCheck] Age from ID DOB ${d.raw}: ${age} years old`);
    if (youngestAge === null || age < youngestAge) {
      youngestAge = age;
    }
    if (age < 18) {
      allOver18 = false;
    }
  }

  return { allOver18, youngestAge };
}

function dobMatchesProfile(profileDob: string, idDates: ParsedDate[]): boolean {
  const parts = profileDob.split("-").map(Number);
  if (parts.length !== 3) return false;
  const [year, month, day] = parts;

  for (const d of idDates) {
    // Direct match
    if (d.year === year && d.month === month && d.day === day) {
      console.log(`[dobMatchProfile] MATCH: ID date "${d.raw}" matches profile DOB ${profileDob}`);
      return true;
    }
    // Swapped day/month (handles DD/MM vs MM/DD ambiguity from OCR)
    if (d.year === year && d.month === day && d.day === month && day <= 12 && month <= 12) {
      console.log(`[dobMatchProfile] MATCH (day/month swapped): ID date "${d.raw}" matches profile DOB ${profileDob}`);
      return true;
    }
  }

  console.log(`[dobMatchProfile] NO MATCH: Profile DOB ${profileDob} not found in any ID date`);
  return false;
}

// ---------- Utility ----------

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

async function sha256HexOfBytes(bytes: Uint8Array): Promise<string> {
  const hashBuffer = await crypto.subtle.digest("SHA-256", bytes);
  return hexEncode(hashBuffer);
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

// ---------- Main handler ----------

Deno.serve(async (req: Request) => {
  console.log("[verify] Function invoked:", req.method, req.url);

  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const { userId, isWali } = await req.json();
    if (!userId) {
      return jsonResponse({ error: "userId is required" }, 400);
    }
    console.log("[verify] userId:", userId, "isWali:", !!isWali);

    // --- Init clients ---
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !supabaseServiceKey) {
      throw new Error("Missing Supabase env vars");
    }
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    const awsRegion = Deno.env.get("AWS_REGION") ?? "ap-southeast-1";
    const awsAccessKeyId = Deno.env.get("AWS_ACCESS_KEY_ID");
    const awsSecretAccessKey = Deno.env.get("AWS_SECRET_ACCESS_KEY");
    if (!awsAccessKeyId || !awsSecretAccessKey) {
      throw new Error("Missing AWS env vars");
    }
    const awsCreds: AwsCreds = { accessKeyId: awsAccessKeyId, secretAccessKey: awsSecretAccessKey, region: awsRegion };
    const rekognitionCollectionId = Deno.env.get("AWS_REKOGNITION_COLLECTION_ID");

    // --- Fetch profile or wali data ---
    let fullName: string | null = null;
    let dateOfBirth: string | null = null;
    let profilePhotoUrl: string | null = null;

    if (isWali) {
      console.log("[verify] Fetching wali data...");
      const { data: wali, error: waliError } = await supabase
        .from("walis")
        .select("name, date_of_birth, photo_url")
        .eq("wali_auth_user_id", userId)
        .eq("status", "confirmed")
        .single();

      if (waliError || !wali) {
        throw new Error(`Wali record not found: ${waliError?.message ?? "no data"}`);
      }
      if (!wali.photo_url) {
        throw new Error("No wali photo found. Upload a photo first.");
      }
      fullName = wali.name;
      dateOfBirth = wali.date_of_birth;
      profilePhotoUrl = wali.photo_url;
      console.log("[verify] Wali:", fullName, "DOB:", dateOfBirth);
    } else {
      console.log("[verify] Fetching profile...");
      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("full_name, date_of_birth, photo_urls, country")
        .eq("id", userId)
        .single();

      if (profileError || !profile) {
        throw new Error(`Profile not found: ${profileError?.message ?? "no data"}`);
      }
      if (!profile.photo_urls?.length) {
        throw new Error("No profile photos found. Upload a photo first.");
      }
      fullName = profile.full_name;
      dateOfBirth = profile.date_of_birth;
      profilePhotoUrl = profile.photo_urls[0];
      console.log("[verify] Profile:", fullName, "DOB:", dateOfBirth, "Country:", profile.country);
    }

    // --- Download ID document ---
    console.log("[verify] Downloading ID document...");
    const { data: idBlob, error: idErr } = await supabase.storage
      .from("verification-docs")
      .download(`${userId}/id-document.jpg`);
    if (idErr || !idBlob) {
      throw new Error(`ID document not found: ${idErr?.message ?? "no data"}`);
    }
    const idBytes = new Uint8Array(await idBlob.arrayBuffer());
    console.log("[verify] ID document size:", idBytes.length, "bytes");

    // ================================================================
    // STAGE 1: DOCUMENT AUTHENTICITY CHECK
    // ================================================================
    console.log("[verify] ========== STAGE 1: DOCUMENT AUTHENTICITY ==========");

    let detectedLines: string[] = [];
    try {
      detectedLines = await detectText(awsCreds, idBytes);
    } catch (e) {
      console.error("[verify] DetectText error:", e);
    }

    console.log("[verify] === EXTRACTED ID TEXT ===");
    for (let i = 0; i < detectedLines.length; i++) {
      console.log(`[verify]   Line ${i + 1}: "${detectedLines[i]}"`);
    }
    console.log("[verify] Total lines:", detectedLines.length);

    const authResult = checkDocumentAuthenticity(detectedLines);
    const documentValid = authResult.score >= 2;
    console.log("[verify] Document authenticity score:", authResult.score, "| documentValid:", documentValid);

    // Extract country ISO from OCR for location cross-check
    const idCountryIso = extractCountryIso(detectedLines);
    console.log("[verify] ID country ISO:", idCountryIso);

    const issues: string[] = [];

    if (!documentValid) {
      issues.push(
        "The uploaded document does not appear to be a valid government ID. Please upload your passport, national ID card, or driver's license."
      );
      console.log("[verify] Document INVALID — skipping Stage 2 (content checks) and selfie-vs-ID comparison");
    }

    // ================================================================
    // STAGE 2: DOCUMENT CONTENT CHECKS (only if document is valid)
    // ================================================================
    let nameMatch = false;
    let dobMatch = false;

    if (documentValid) {
      console.log("[verify] ========== STAGE 2: DOCUMENT CONTENT CHECKS ==========");

      // 2a. Extract dates and find plausible birth dates
      const allIdDates = extractDatesFromId(detectedLines);
      const birthDates = getPlausibleBirthDates(allIdDates);
      console.log("[verify] Plausible birth dates:", birthDates.length);

      // 2b. Age check — HARD REJECT if under 18
      const ageCheck = checkAgeFromDates(birthDates);
      if (!ageCheck.allOver18 && ageCheck.youngestAge !== null) {
        console.log("[verify] UNDERAGE HARD REJECT: youngest age =", ageCheck.youngestAge);
        if (isWali) {
          await supabase
            .from("walis")
            .update({
              wali_verification_status: "rejected",
              wali_selfie_url: profilePhotoUrl,
              wali_id_document_url: `verification-docs/${userId}/id-document.jpg`,
            })
            .eq("wali_auth_user_id", userId);
        } else {
          await supabase
            .from("profiles")
            .update({
              verification_status: "rejected",
              selfie_url: `verification-docs/${userId}/selfie.jpg`,
              id_document_url: `verification-docs/${userId}/id-document.jpg`,
            })
            .eq("id", userId);
        }

        return jsonResponse({
          status: "rejected",
          reasons: ["You must be 18 or older to use this app. Your ID shows you are under 18."],
          score: 0,
          profileFaceScore: 0,
          idFaceScore: 0,
          nameMatch: false,
          dobMatch: false,
          documentAuthentic: true,
        });
      }

      // 2c. DOB match against profile
      if (dateOfBirth && birthDates.length > 0) {
        dobMatch = dobMatchesProfile(dateOfBirth, birthDates);
        if (!dobMatch) {
          console.log("[verify] DOB MISMATCH");
          issues.push("The date of birth on your ID does not match your profile.");
        }
      } else {
        // No birth dates extracted or no profile DOB — can't compare, skip
        dobMatch = false;
        console.log("[verify] DOB comparison skipped (no birth dates extracted or no profile DOB)");
      }

      // 2d. Name match (strict exact-match, no fuzzy/equivalents)
      if (fullName) {
        nameMatch = nameMatchesFromOcr(fullName, detectedLines);
        if (!nameMatch) {
          console.log("[verify] NAME MISMATCH");
          issues.push("The name on your ID does not match your profile name.");
        }
      }
    } else {
      console.log("[verify] ========== STAGE 2: SKIPPED (document not valid) ==========");
    }

    // ================================================================
    // STAGE 3: FACE MATCHING
    // ================================================================
    console.log("[verify] ========== STAGE 3: FACE MATCHING ==========");

    // Download profile photo
    const profilePhotoPath = extractStoragePath(profilePhotoUrl!, "profile-photos");
    console.log("[verify] Downloading profile photo:", profilePhotoPath);
    const { data: profilePhotoBlob, error: profilePhotoErr } = await supabase.storage
      .from("profile-photos")
      .download(profilePhotoPath);
    if (profilePhotoErr || !profilePhotoBlob) {
      throw new Error(`Profile photo not found: ${profilePhotoErr?.message ?? "no data"}`);
    }
    const profilePhotoBytes = new Uint8Array(await profilePhotoBlob.arrayBuffer());
    console.log("[verify] Profile photo size:", profilePhotoBytes.length, "bytes");

    // Download selfie
    console.log("[verify] Downloading selfie...");
    const { data: selfieBlob, error: selfieErr } = await supabase.storage
      .from("verification-docs")
      .download(`${userId}/selfie.jpg`);
    if (selfieErr || !selfieBlob) {
      throw new Error(`Selfie not found: ${selfieErr?.message ?? "no data"}`);
    }
    const selfieBytes = new Uint8Array(await selfieBlob.arrayBuffer());
    console.log("[verify] Selfie size:", selfieBytes.length, "bytes");

    // 3a. Selfie vs Profile Photo
    let profileFaceScore = 0;
    let profileFaceResult: CompareFacesResult = { score: 0 };

    console.log("[verify] --- 3a: Selfie vs Profile Photo ---");
    try {
      profileFaceResult = await compareFaces(awsCreds, selfieBytes, profilePhotoBytes);
      profileFaceScore = profileFaceResult.score;
      console.log("[verify] profileFaceScore:", profileFaceScore);
    } catch (e) {
      console.error("[verify] compareFaces (selfie vs profile) threw:", e);
      issues.push("Could not compare selfie to profile photo due to a processing error.");
    }

    if (profileFaceResult.errorType === "no_face_source") {
      issues.push("No face detected in your selfie. Please retake with good lighting and your face clearly visible.");
    } else if (profileFaceResult.errorType === "no_face_target") {
      issues.push("No face detected in your profile photo. Please update your profile photo first.");
    } else if (profileFaceResult.errorType === "low_quality") {
      issues.push("Your selfie photo quality is too low. Please retake in better lighting.");
    } else if (profileFaceScore < 75 && !profileFaceResult.errorType) {
      console.log("[verify] profileFaceScore", profileFaceScore, "< 75");
      issues.push("Your selfie doesn't match your profile photos.");
    }

    // 3b. Selfie vs ID Photo — ONLY if document is valid
    let idFaceScore = 0;
    let idFaceResult: CompareFacesResult = { score: 0 };

    if (documentValid) {
      console.log("[verify] --- 3b: Selfie vs ID Photo ---");
      try {
        idFaceResult = await compareFaces(awsCreds, selfieBytes, idBytes);
        idFaceScore = idFaceResult.score;
        console.log("[verify] idFaceScore:", idFaceScore);
      } catch (e) {
        console.error("[verify] compareFaces (selfie vs ID) threw:", e);
        issues.push("Could not compare selfie to ID photo due to a processing error.");
      }

      if (idFaceResult.errorType === "no_face_source") {
        // Only add if not already reported from profile comparison
        if (profileFaceResult.errorType !== "no_face_source") {
          issues.push("No face detected in your selfie. Please retake with good lighting.");
        }
      } else if (idFaceResult.errorType === "no_face_target") {
        issues.push("No face detected in your ID photo. Please upload a clearer photo of your ID.");
      } else if (idFaceResult.errorType === "low_quality") {
        issues.push("Your ID photo quality is too low for reliable comparison. Please use a clearer photo.");
      } else if (idFaceScore < 75 && !idFaceResult.errorType) {
        console.log("[verify] idFaceScore", idFaceScore, "< 75");
        issues.push("Your selfie doesn't match your ID photo.");
      }
    } else {
      console.log("[verify] --- 3b: Selfie vs ID Photo SKIPPED (document not valid) ---");
    }

    // ================================================================
    // STAGE 4: FINAL DECISION
    // ================================================================
    console.log("[verify] ========== STAGE 4: FINAL DECISION ==========");
    console.log("[verify] Issues:", issues.length, issues);
    console.log("[verify] profileFaceScore:", profileFaceScore, "idFaceScore:", idFaceScore, "nameMatch:", nameMatch, "dobMatch:", dobMatch, "documentValid:", documentValid);

    let status: string;

    if (issues.length > 0) {
      status = "rejected";
      console.log("[verify] REJECTED with", issues.length, "issue(s)");
    } else if (documentValid && profileFaceScore >= 90 && idFaceScore >= 85 && nameMatch) {
      status = "verified";
      console.log("[verify] VERIFIED — all checks passed with high confidence");
    } else if (profileFaceScore >= 75 && profileFaceScore < 90) {
      status = "pending_review";
      console.log("[verify] PENDING_REVIEW — profile face score borderline:", profileFaceScore);
    } else if (documentValid && idFaceScore >= 75 && idFaceScore < 85) {
      status = "pending_review";
      console.log("[verify] PENDING_REVIEW — ID face score borderline:", idFaceScore);
    } else if (documentValid && profileFaceScore >= 90 && idFaceScore >= 85 && !nameMatch) {
      status = "pending_review";
      console.log("[verify] PENDING_REVIEW — high face scores but name not matched (possibly non-Latin script)");
    } else {
      status = "pending_review";
      console.log("[verify] PENDING_REVIEW — fallthrough");
    }

    // ================================================================
    // STAGE 4.5: UNIQUENESS CHECKS (only for verified status)
    // ================================================================
    let idDocumentHash: string | null = null;
    let rekognitionFaceId: string | null = null;

    if (status === "verified" && rekognitionCollectionId) {
      console.log("[verify] ========== STAGE 4.5: UNIQUENESS CHECKS ==========");

      // 4.5a: ID document hash uniqueness
      idDocumentHash = await sha256HexOfBytes(idBytes);
      console.log("[verify] ID document hash:", idDocumentHash);

      // Check profiles table (exclude current user for re-verification)
      const { data: profileHashMatch, error: profileHashErr } = await supabase
        .from("profiles")
        .select("id")
        .eq("id_document_hash", idDocumentHash)
        .neq("id", userId)
        .maybeSingle();

      if (profileHashErr) {
        console.error("[verify] Profile hash lookup error:", profileHashErr);
        return jsonResponse({ error: "ID uniqueness check unavailable", status: "error" }, 500);
      }

      // Check walis table (exclude current user for re-verification)
      const { data: waliHashMatch, error: waliHashErr } = await supabase
        .from("walis")
        .select("wali_auth_user_id")
        .eq("id_document_hash", idDocumentHash)
        .neq("wali_auth_user_id", userId)
        .maybeSingle();

      if (waliHashErr) {
        console.error("[verify] Wali hash lookup error:", waliHashErr);
        return jsonResponse({ error: "ID uniqueness check unavailable", status: "error" }, 500);
      }

      if (profileHashMatch || waliHashMatch) {
        console.log("[verify] DUPLICATE ID DETECTED. Hash:", idDocumentHash,
          "Matched profile:", profileHashMatch?.id ?? "none",
          "Matched wali:", waliHashMatch?.wali_auth_user_id ?? "none");
        status = "rejected";
        issues.push("This ID document has already been used to verify another account.");
      }

      // 4.5b: Face uniqueness (only if still verified after hash check)
      if (status === "verified") {
        let searchResult: SearchFacesResult;
        try {
          searchResult = await searchFacesByImage(awsCreds, selfieBytes, rekognitionCollectionId, userId);
        } catch (searchErr) {
          console.error("[verify] SearchFacesByImage error:", searchErr);
          return jsonResponse({ error: "Face uniqueness check unavailable. Please try again.", status: "error" }, 500);
        }

        console.log("[verify] SearchFacesByImage result:", JSON.stringify(searchResult));

        if (searchResult.duplicateFound) {
          console.log("[verify] DUPLICATE FACE DETECTED. Matched:", searchResult.matchedExternalId,
            "Similarity:", searchResult.similarity);
          status = "rejected";
          issues.push("This face is already registered on another account.");
        }
      }

      // 4.5c: Index face (only if STILL verified after both checks)
      if (status === "verified") {
        const role = isWali ? "wali" : "match";
        const externalImageId = `${role}_${userId}`;
        try {
          const indexResult = await indexFace(awsCreds, selfieBytes, externalImageId, rekognitionCollectionId);
          rekognitionFaceId = indexResult.faceId;
          console.log("[verify] Face indexed. FaceId:", rekognitionFaceId, "ExternalImageId:", externalImageId);
        } catch (indexErr) {
          // Non-fatal: proceed with verification, log loudly. Face will be re-indexed on next verification.
          console.error("[verify] IndexFaces FAILED (non-fatal, proceeding):", indexErr);
        }
      }
    } else if (status === "verified" && !rekognitionCollectionId) {
      console.log("[verify] Stage 4.5 SKIPPED — AWS_REKOGNITION_COLLECTION_ID not configured");
    }

    // ================================================================
    // LOCATION VERIFICATION CROSS-CHECK (matches only, verified only, not walis)
    // ================================================================
    let locationFlag: string | null = null;
    let locationVerified = false;

    if (!isWali && status === "verified") {
      const { data: profileLoc } = await supabase
        .from("profiles")
        .select("country, gps_country")
        .eq("id", userId)
        .maybeSingle();

      const typedCountry = profileLoc?.country ?? null;
      const gpsCountry = profileLoc?.gps_country ?? null;

      console.log("[verify] Location signals — typed:", typedCountry, "gps:", gpsCountry, "id:", idCountryIso);

      if (typedCountry && idCountryIso) {
        const idMatches = idCountryIso === typedCountry;
        const gpsMatches = gpsCountry ? gpsCountry === typedCountry : null;

        if (idMatches && (gpsMatches === true || gpsMatches === null)) {
          locationVerified = true;
          locationFlag = null;
        } else if (idMatches && gpsMatches === false) {
          // ID matches typed, but GPS doesn't (traveler scenario)
          locationFlag = "partial";
        } else if (!idMatches && gpsMatches === true) {
          // GPS matches typed, but ID is from elsewhere
          locationFlag = "partial";
        } else if (!idMatches && gpsMatches === false) {
          // Both mismatch — suspicious
          locationFlag = "full";
        } else if (!idMatches && gpsMatches === null) {
          // ID mismatches, no GPS — partial signal
          locationFlag = "partial";
        }
        console.log("[verify] Location cross-check result — verified:", locationVerified, "flag:", locationFlag);
      } else {
        console.log("[verify] Skipping location cross-check (missing typedCountry or idCountryIso)");
      }
    }

    // Update profile or wali record
    console.log("[verify] Updating status:", status, "isWali:", !!isWali);
    if (isWali) {
      const waliUpdate: Record<string, unknown> = {
        wali_verification_status: status,
        wali_selfie_url: profilePhotoUrl,
        wali_id_document_url: `verification-docs/${userId}/id-document.jpg`,
      };
      if (status === "verified") {
        if (idDocumentHash) waliUpdate.id_document_hash = idDocumentHash;
        if (rekognitionFaceId) waliUpdate.rekognition_face_id = rekognitionFaceId;
      }
      const { error: updateError } = await supabase
        .from("walis")
        .update(waliUpdate)
        .eq("wali_auth_user_id", userId);

      if (updateError) {
        console.error("[verify] Wali update error:", updateError);
        throw new Error("Failed to update verification status.");
      }
    } else {
      const profileUpdate: Record<string, unknown> = {
        verification_status: status,
        selfie_url: `verification-docs/${userId}/selfie.jpg`,
        id_document_url: `verification-docs/${userId}/id-document.jpg`,
      };
      if (status === "verified") {
        if (idDocumentHash) profileUpdate.id_document_hash = idDocumentHash;
        if (rekognitionFaceId) profileUpdate.rekognition_face_id = rekognitionFaceId;
      }
      // Location verification fields — write regardless of status (id_country is harmless metadata)
      if (idCountryIso) profileUpdate.id_country = idCountryIso;
      if (locationFlag !== null) profileUpdate.location_flag = locationFlag;
      profileUpdate.location_verified = locationVerified;
      const { error: updateError } = await supabase
        .from("profiles")
        .update(profileUpdate)
        .eq("id", userId);

      if (updateError) {
        console.error("[verify] Profile update error:", updateError);
        throw new Error("Failed to update verification status.");
      }
    }

    const result = {
      status,
      reasons: issues,
      score: Math.min(profileFaceScore, documentValid ? idFaceScore : profileFaceScore),
      profileFaceScore,
      idFaceScore,
      nameMatch,
      dobMatch,
      documentAuthentic: documentValid,
    };

    console.log("[verify] DONE:", JSON.stringify(result));
    return jsonResponse(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const stack = error instanceof Error ? error.stack : undefined;
    console.error("[verify] FATAL:", message, stack);
    return jsonResponse({ error: message, status: "error" }, 500);
  }
});
