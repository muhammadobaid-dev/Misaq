import * as ImagePicker from 'expo-image-picker';
import { File } from 'expo-file-system';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import { supabase } from './supabase';

const BUCKET = 'profile-photos';

/** Call the validate-photo edge function to check for a human face and match against verified selfie */
async function validatePhotoHasFace(photoUrl: string, userId: string): Promise<void> {
  const { data, error } = await supabase.functions.invoke('validate-photo', {
    body: { photoUrl, userId },
  });

  if (error) {
    // Try to extract the validation response from the error context
    try {
      const ctx = (error as any).context;
      if (ctx && typeof ctx.json === 'function') {
        const body = await ctx.json();
        if (body?.valid === false && body?.reason) {
          throw new Error(body.reason);
        }
      }
    } catch (parseErr) {
      if (parseErr instanceof Error && parseErr.message !== 'Photo validation failed. Please try again.') {
        throw parseErr;
      }
    }
    throw new Error('Photo validation failed. Please try again.');
  }

  if (data && data.valid === false) {
    throw new Error(data.reason ?? 'No human face detected in this photo. Please upload a photo that clearly shows your face.');
  }
}

/** Compress and resize an image URI, then upload to Supabase storage */
async function compressAndUpload(imageUri: string, userId: string): Promise<string> {
  // Resize and compress
  const manipulated = await manipulateAsync(
    imageUri,
    [{ resize: { width: 1024 } }],
    { compress: 0.7, format: SaveFormat.JPEG }
  );

  // Read as ArrayBuffer (reliable on React Native, unlike fetch().blob())
  const file = new File(manipulated.uri);
  const arrayBuffer = await file.arrayBuffer();

  const filename = `${Date.now()}.jpg`;
  const path = `${userId}/${filename}`;

  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(path, arrayBuffer, { contentType: 'image/jpeg', upsert: false });

  if (error) {
    console.error('Supabase upload error:', error);
    throw new Error('Failed to upload photo. Please try again.');
  }

  const { data } = supabase.storage.from(BUCKET).getPublicUrl(path);
  return data.publicUrl;
}

export async function pickAndUploadPhoto(userId: string): Promise<string | null> {
  const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (status !== 'granted') {
    throw new Error('Please allow photo access in Settings to upload photos.');
  }

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    quality: 0.8,
  });

  if (result.canceled || !result.assets[0]) {
    return null;
  }

  const url = await compressAndUpload(result.assets[0].uri, userId);
  try {
    await validatePhotoHasFace(url, userId);
  } catch (err) {
    // Clean up the uploaded photo since it failed validation
    await deletePhoto(url).catch(() => {});
    throw err;
  }
  return url;
}

export async function takeAndUploadPhoto(userId: string): Promise<string | null> {
  const { status } = await ImagePicker.requestCameraPermissionsAsync();
  if (status !== 'granted') {
    throw new Error('Please allow camera access in Settings to take photos.');
  }

  const result = await ImagePicker.launchCameraAsync({
    mediaTypes: ['images'],
    quality: 0.8,
  });

  if (result.canceled || !result.assets[0]) {
    return null;
  }

  const url = await compressAndUpload(result.assets[0].uri, userId);
  try {
    await validatePhotoHasFace(url, userId);
  } catch (err) {
    // Clean up the uploaded photo since it failed validation
    await deletePhoto(url).catch(() => {});
    throw err;
  }
  return url;
}

export async function deletePhoto(photoUrl: string): Promise<void> {
  const marker = `${BUCKET}/`;
  const idx = photoUrl.indexOf(marker);
  if (idx === -1) {
    throw new Error('Invalid photo URL.');
  }
  const path = photoUrl.substring(idx + marker.length);

  const { error } = await supabase.storage.from(BUCKET).remove([path]);
  if (error) {
    throw new Error('Failed to delete photo. Please try again.');
  }
}

export async function updatePhotoUrls(userId: string, urls: string[]): Promise<void> {
  const { error } = await supabase
    .from('profiles')
    .update({ photo_urls: urls })
    .eq('id', userId);

  if (error) {
    throw new Error('Failed to save photo changes. Please try again.');
  }
}
