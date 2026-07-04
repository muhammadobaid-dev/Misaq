import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { supabase } from '@/lib/supabase';

// ─── Types ─────────────────────────────────────────────────────────

export type NotificationType =
  | 'new_message'
  | 'mutual_match'
  | 'wali_confirmed'
  | 'wali_declined'
  | 'strong_match';

export type NotificationPreferences = {
  new_message: boolean;
  mutual_match: boolean;
  wali_confirmed: boolean;
  wali_declined: boolean;
  strong_match: boolean;
};

export const DEFAULT_PREFERENCES: NotificationPreferences = {
  new_message: true,
  mutual_match: true,
  wali_confirmed: true,
  wali_declined: true,
  strong_match: true,
};

// ─── Push Token Registration ───────────────────────────────────────

export async function registerPushToken(userId: string): Promise<string | null> {
  try {
    // Expo Go doesn't support push notifications
    if (Constants.appOwnership === 'expo') {
      console.log('Push notifications not supported in Expo Go, skipping');
      return null;
    }

    // Only register on physical devices
    if (!Device.isDevice) {
      console.log('Push notifications require a physical device');
      return null;
    }

    // Check/request permissions
    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;

    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }

    if (finalStatus !== 'granted') {
      console.log('Push notification permission not granted');
      return null;
    }

    // Get Expo push token
    const projectId = Constants.expoConfig?.extra?.eas?.projectId;
    const tokenData = await Notifications.getExpoPushTokenAsync({
      ...(projectId ? { projectId } : {}),
    });
    const token = tokenData.data;

    // Upsert into push_tokens
    const { error } = await supabase
      .from('push_tokens')
      .upsert(
        {
          user_id: userId,
          expo_push_token: token,
          platform: Platform.OS,
          enabled: true,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id,expo_push_token' }
      );

    if (error) {
      console.error('Failed to register push token:', error);
      return null;
    }

    console.log('Push token registered:', token.substring(0, 20) + '...');
    return token;
  } catch (err) {
    console.error('Push token registration failed:', err);
    return null;
  }
}

export async function unregisterPushToken(userId: string): Promise<void> {
  const { error } = await supabase
    .from('push_tokens')
    .delete()
    .eq('user_id', userId);

  if (error) {
    console.error('Failed to unregister push tokens:', error);
  }
}

// ─── Notification Preferences ──────────────────────────────────────

export async function getNotificationPreferences(
  userId: string
): Promise<NotificationPreferences> {
  const { data, error } = await supabase
    .from('profiles')
    .select('notification_preferences')
    .eq('id', userId)
    .single();

  if (error || !data?.notification_preferences) {
    return DEFAULT_PREFERENCES;
  }

  return { ...DEFAULT_PREFERENCES, ...data.notification_preferences };
}

export async function updateNotificationPreferences(
  userId: string,
  prefs: NotificationPreferences
): Promise<void> {
  const { error } = await supabase
    .from('profiles')
    .update({ notification_preferences: prefs })
    .eq('id', userId);

  if (error) {
    console.error('Failed to update notification preferences:', error);
    throw new Error('Failed to update preferences');
  }
}

// ─── Send Notification (via Edge Function) ─────────────────────────

export async function sendNotification(
  userId: string,
  type: NotificationType,
  title: string,
  body: string,
  data?: Record<string, unknown>
): Promise<void> {
  const { error } = await supabase.functions.invoke('notify', {
    body: { userId, type, title, body, data: data ?? {} },
  });

  if (error) {
    console.error('sendNotification error:', error);
    // Don't throw — notifications are fire-and-forget
  }
}

// ─── Android Channel Setup ─────────────────────────────────────────

export async function setupAndroidChannel(): Promise<void> {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'Default',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#1B8F6E',
    });
  }
}

// ─── Configure Foreground Behavior ─────────────────────────────────

export function configureForegroundHandler(): void {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
}
