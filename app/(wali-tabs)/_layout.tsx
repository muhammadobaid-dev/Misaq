import { Redirect, Tabs } from 'expo-router';
import React from 'react';

import { AnimatedTabBar } from '@/components/tab-bar/animated-tab-bar';
import { useAuth } from '@/contexts/auth';

export default function WaliTabLayout() {
  // Guard against file-based routing mounting this layout when there's no
  // session — root _layout's conditional Stack doesn't always prevent it.
  const { session } = useAuth();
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
      <Tabs.Screen name="overview" options={{ title: 'Overview' }} />
      <Tabs.Screen name="chats" options={{ title: 'Chats' }} />
      <Tabs.Screen name="settings" options={{ title: 'Settings' }} />
    </Tabs>
  );
}
