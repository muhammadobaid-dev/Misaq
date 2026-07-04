import { Redirect, Tabs } from 'expo-router';
import React from 'react';

import { AnimatedTabBar } from '@/components/tab-bar/animated-tab-bar';
import { useAuth } from '@/contexts/auth';
import { useGpsRefresh } from '@/lib/useGpsRefresh';

export default function TabLayout() {
  const { session, user } = useAuth();
  // useGpsRefresh must run on every render to satisfy rules-of-hooks
  // (hook count must be constant), so we call it before the session guard.
  // It handles a nullable user.id internally.
  useGpsRefresh(user?.id);
  // Guard against file-based routing mounting this layout when there's no
  // session — root _layout's conditional Stack doesn't always prevent it.
  if (!session) {
    return <Redirect href="/(auth)/welcome" />;
  }

  return (
    <Tabs
      tabBar={(props) => <AnimatedTabBar {...props} />}
      screenOptions={{
        headerShown: false,
        animation: 'shift',
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Home' }} />
      <Tabs.Screen name="chats" options={{ title: 'Chats' }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile' }} />
      <Tabs.Screen name="explore" options={{ href: null }} />
    </Tabs>
  );
}
