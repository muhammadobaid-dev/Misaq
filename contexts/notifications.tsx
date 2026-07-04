import React, { createContext, useContext, useEffect, useRef } from 'react';
import * as Notifications from 'expo-notifications';
import { useRouter } from 'expo-router';
import { useAuth } from '@/contexts/auth';
import {
  registerPushToken,
  setupAndroidChannel,
  configureForegroundHandler,
} from '@/lib/notification-service';

// ─── Context ───────────────────────────────────────────────────────

type NotificationContextType = {
  // Extensible for future features (badge count, etc.)
};

const NotificationContext = createContext<NotificationContextType>({});

// ─── Provider ──────────────────────────────────────────────────────

export function NotificationProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const router = useRouter();
  const notificationListener = useRef<Notifications.EventSubscription | null>(null);
  const responseListener = useRef<Notifications.EventSubscription | null>(null);

  // Configure foreground handler once
  useEffect(() => {
    configureForegroundHandler();
    setupAndroidChannel();
  }, []);

  // Register push token when user is authenticated
  useEffect(() => {
    if (!user?.id) return;
    registerPushToken(user.id).catch((err) => {
      console.error('Push token registration error:', err);
    });
  }, [user?.id]);

  // Set up notification listeners
  useEffect(() => {
    // Foreground notification received
    notificationListener.current = Notifications.addNotificationReceivedListener(
      (notification) => {
        console.log('Notification received:', notification.request.content.title);
      }
    );

    // User tapped on notification
    responseListener.current = Notifications.addNotificationResponseReceivedListener(
      (response) => {
        const data = response.notification.request.content.data;
        handleNotificationTap(data);
      }
    );

    return () => {
      if (notificationListener.current) {
        notificationListener.current.remove();
      }
      if (responseListener.current) {
        responseListener.current.remove();
      }
    };
  }, []);

  function handleNotificationTap(data: Record<string, unknown>) {
    const type = data.type as string;

    switch (type) {
      case 'new_message':
      case 'mutual_match':
        if (data.conversationId) {
          router.push({
            pathname: '/chat/[conversationId]',
            params: { conversationId: data.conversationId as string },
          } as any);
        }
        break;

      case 'wali_confirmed':
      case 'wali_declined':
        router.push('/(tabs)/profile' as any);
        break;

      case 'strong_match':
        router.push('/(tabs)' as any);
        break;

      default:
        console.log('Unknown notification type:', type);
        break;
    }
  }

  return (
    <NotificationContext.Provider value={{}}>
      {children}
    </NotificationContext.Provider>
  );
}

export function useNotifications() {
  return useContext(NotificationContext);
}
