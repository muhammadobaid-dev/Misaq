import * as ImagePicker from 'expo-image-picker';
import { File } from 'expo-file-system';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import { supabase } from './supabase';
import type { VerificationStatus } from '@/types/profile';

const BUCKET = 'verification-docs';

export type VerificationResult = {
  status: VerificationStatus;
  score: number;
  reasons?: string[];
  profileFaceScore?: number;
  idFaceScore?: number;
  nameMatch?: boolean;
  dobMatch?: boolean;
  documentAuthentic?: boolean;
  /** @deprecated Use reasons array instead */
  rejectionReason?: string;
  /** @deprecated No longer returned */
  photoError?: 'selfie' | 'id' | 'profile';
  /** @deprecated Use reasons array instead */
  dobMismatch?: boolean;
};

/** Compress and resize an image, then upload to verification-docs bucket */
async function compressAndUpload(
  imageUri: string,
  storagePath: string
): Promise<string> {
  let manipulated;
  try {
    manipulated = await manipulateAsync(
      imageUri,
      [{ resize: { width: 1024 } }],
      { compress: 0.7, format: SaveFormat.JPEG }
    );
  } catch (manipErr) {
    console.error(`Image manipulation failed for ${storagePath}:`, manipErr);
    throw new Error('Failed to process image. Please try a different photo.');
  }

  const file = new File(manipulated.uri);
  const arrayBuffer = await file.arrayBuffer();
  const uint8Array = new Uint8Array(arrayBuffer);

  console.log(`Uploading ${storagePath}: ${uint8Array.byteLength} bytes, content-type: image/jpeg`);

  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(storagePath, uint8Array, {
      contentType: 'image/jpeg',
      upsert: true,
    });

  if (error) {
    console.error(`Verification upload error for ${storagePath}:`, {
      message: error.message,
      name: error.name,
      status: (error as any).statusCode ?? (error as any).status,
      details: (error as any).error ?? (error as any).details,
    });
    throw new Error('Failed to upload image. Please try again.');
  }

  return storagePath;
}

/** Upload a selfie image to verification-docs/{userId}/selfie.jpg */
export async function uploadSelfie(
  userId: string,
  imageUri: string
): Promise<string> {
  return compressAndUpload(imageUri, `${userId}/selfie.jpg`);
}

/** Upload an ID document image to verification-docs/{userId}/id-document.jpg */
export async function uploadIdDocument(
  userId: string,
  imageUri: string
): Promise<string> {
  return compressAndUpload(imageUri, `${userId}/id-document.jpg`);
}

/** Capture a selfie using the front camera (live camera only, no gallery). */
export async function captureSelfie(): Promise<string | null> {
  const { status } = await ImagePicker.requestCameraPermissionsAsync();
  if (status !== 'granted') {
    throw new Error('Please allow camera access in Settings to take a selfie.');
  }

  const result = await ImagePicker.launchCameraAsync({
    cameraType: ImagePicker.CameraType.front,
    mediaTypes: ['images'],
    quality: 0.8,
  });

  if (result.canceled || !result.assets[0]) {
    return null;
  }

  return result.assets[0].uri;
}

/** Pick or capture an ID document photo */
export async function pickOrCaptureIdDocument(
  method: 'camera' | 'gallery'
): Promise<string | null> {
  if (method === 'camera') {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      throw new Error('Please allow camera access in Settings.');
    }

    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      quality: 0.8,
    });

    if (result.canceled || !result.assets[0]) {
      return null;
    }

    return result.assets[0].uri;
  }

  // Gallery
  const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (status !== 'granted') {
    throw new Error('Please allow photo access in Settings.');
  }

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    quality: 0.8,
  });

  if (result.canceled || !result.assets[0]) {
    return null;
  }

  return result.assets[0].uri;
}

/** Call the verify-identity Edge Function */
export async function startVerification(
  userId: string,
  options?: { isWali?: boolean }
): Promise<VerificationResult> {
  const { data, error } = await supabase.functions.invoke('verify-identity', {
    body: { userId, isWali: options?.isWali ?? false },
  });

  if (error) {
    console.error('Verification function error:', error);

    // Try to extract rejection details from the error context body
    try {
      const ctx = (error as any).context;
      if (ctx && typeof ctx.json === 'function') {
        const body = await ctx.json();
        if (body?.status === 'rejected' && body?.reasons?.length) {
          return {
            status: 'rejected',
            score: body.score ?? 0,
            reasons: body.reasons,
            profileFaceScore: body.profileFaceScore,
            idFaceScore: body.idFaceScore,
            nameMatch: body.nameMatch,
            dobMatch: body.dobMatch,
            documentAuthentic: body.documentAuthentic,
          };
        }
        if (body?.error) {
          throw new Error(body.error);
        }
      }
    } catch (parseErr) {
      if (parseErr instanceof Error && parseErr.message !== 'Verification failed. Please try again.') {
        throw parseErr;
      }
    }

    throw new Error('Verification failed. Please try again.');
  }

  if (!data) {
    throw new Error('Verification failed. No response received.');
  }

  if (data.status === 'error') {
    throw new Error(data.error ?? 'Verification failed. Please try again.');
  }

  return data as VerificationResult;
}

/** Fetch current verification status from profiles */
export async function getVerificationStatus(
  userId: string
): Promise<VerificationStatus> {
  const { data, error } = await supabase
    .from('profiles')
    .select('verification_status')
    .eq('id', userId)
    .single();

  if (error || !data) {
    return 'unverified';
  }

  return data.verification_status ?? 'unverified';
}
