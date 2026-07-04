import { useEffect, useState } from 'react';
import { DarkTheme, DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import 'react-native-reanimated';

import { useColorScheme } from '@/hooks/use-color-scheme';
import { AuthProvider, useAuth } from '@/contexts/auth';
import { NotificationProvider } from '@/contexts/notifications';
import { ThemeProvider as AppThemeProvider } from '@/contexts/theme';
import { getOnboardingSeen } from '@/components/onboarding/onboarding-storage';

export const unstable_settings = {
  anchor: '(tabs)',
};

function RootLayoutNav() {
  const colorScheme = useColorScheme();
  const { session, isLoading, profile, profileLoading, pendingWaliInvite, isWali, waliRecord, currentRole } = useAuth();
  const theme = colorScheme === 'dark' ? DarkTheme : DefaultTheme;

  // Pre-auth onboarding flag — only consulted on the no-session branch.
  const [onboardingSeen, setOnboardingSeen] = useState<boolean | null>(null);
  useEffect(() => {
    getOnboardingSeen().then(setOnboardingSeen);
  }, []);

  console.log('[ROUTING] session:', !!session, 'isLoading:', isLoading, 'profileLoading:', profileLoading, 'onboardingSeen:', onboardingSeen, 'profile:', !!profile, 'profile_completed:', profile?.profile_completed);

  // 1. Loading — show spinner while auth/profile is resolving, OR while we wait
  //    for the onboarding flag (only relevant when there's no session).
  if (
    isLoading ||
    (session && profileLoading) ||
    (!session && onboardingSeen === null)
  ) {
    console.log('[ROUTING] -> Loading spinner');
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  // 2. No session → onboarding (first launch) or auth screens
  if (!session) {
    console.log('[ROUTING] -> Auth (no session)');
    return (
      <ThemeProvider value={theme}>
        <Stack
          screenOptions={{ headerShown: false }}
          initialRouteName={onboardingSeen ? '(auth)' : 'onboarding'}
        >
          <Stack.Screen name="onboarding" />
          <Stack.Screen name="(auth)" />
        </Stack>
        <StatusBar style="auto" />
      </ThemeProvider>
    );
  }

  // 3. Wali verified → wali dashboard with chat and settings (only when currentRole is 'wali')
  if (session && isWali && waliRecord?.wali_verification_status === 'verified' && currentRole === 'wali') {
    console.log('[ROUTING] -> Branch 3: Wali verified dashboard');
    return (
      <ThemeProvider value={theme}>
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="(wali-tabs)" />
          <Stack.Screen name="wali-chat/readonly/[conversationId]" options={{ headerShown: true, title: 'Conversation', animation: 'slide_from_right' }} />
          <Stack.Screen name="wali-chat/[conversationId]" options={{ headerShown: true, title: 'Chat', animation: 'slide_from_right' }} />
          <Stack.Screen name="wali-match-profile" options={{ presentation: 'modal', headerShown: false, animation: 'fade_from_bottom' }} />
          <Stack.Screen name="wali-onboarding" />
          <Stack.Screen name="settings" options={{ animation: 'slide_from_right' }} />
          <Stack.Screen name="wali-notifications" options={{ headerShown: true, title: 'Notifications', animation: 'slide_from_right' }} />
        </Stack>
        <StatusBar style="auto" />
      </ThemeProvider>
    );
  }

  // 4. Wali not verified → onboarding + verification modal (only when currentRole is 'wali')
  if (session && isWali && currentRole === 'wali') {
    console.log('[ROUTING] -> Branch 4: Wali not verified (wali-onboarding + verification)');
    return (
      <ThemeProvider value={theme}>
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="wali-onboarding" />
          <Stack.Screen name="verification" options={{ presentation: 'modal', headerShown: false }} />
        </Stack>
        <StatusBar style="auto" />
      </ThemeProvider>
    );
  }

  // 5. Regular user sub-states
  // Every condition is guarded by `session` so a no-session render with a
  // stale `profile` left over from a race CANNOT fall into one of these branches.
  const accountRestricted = session && profile && profile.account_status && profile.account_status !== 'active';
  const needsProfileSetup = session && profile && !profile.profile_completed;
  const profileComplete = profile?.profile_completed;
  const needsWaliSetup = session && profileComplete && profile?.wali_status === null;

  // Account restricted → restricted screen + appeal
  if (accountRestricted) {
    console.log('[ROUTING] -> Branch 5a: Account restricted');
    return (
      <ThemeProvider value={theme}>
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="account-restricted" options={{ gestureEnabled: false }} />
          <Stack.Screen name="appeal" options={{ presentation: 'modal' }} />
        </Stack>
        <StatusBar style="auto" />
      </ThemeProvider>
    );
  }

  // Pending wali invite → confirmation screen
  if (session && pendingWaliInvite) {
    console.log('[ROUTING] -> Branch 5b: Pending wali invite (wali-confirm)');
    return (
      <ThemeProvider value={theme}>
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="wali-confirm" />
        </Stack>
        <StatusBar style="auto" />
      </ThemeProvider>
    );
  }

  // Profile setup needed
  if (needsProfileSetup) {
    console.log('[ROUTING] -> Branch 5c: Profile setup needed ((profile-setup))');
    return (
      <ThemeProvider value={theme}>
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="(profile-setup)" />
          <Stack.Screen name="verification" options={{ presentation: 'modal', headerShown: false }} />
        </Stack>
        <StatusBar style="auto" />
      </ThemeProvider>
    );
  }

  // Wali setup needed
  if (needsWaliSetup) {
    console.log('[ROUTING] -> Branch 5d: Wali setup needed (wali-setup)');
    return (
      <ThemeProvider value={theme}>
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="wali-setup" />
        </Stack>
        <StatusBar style="auto" />
      </ThemeProvider>
    );
  }

  // 6. Profile complete — full app with all regular user screens.
  // Guarded by `session` so this branch can only fire for an authenticated
  // user; without the guard, a race that leaves `session=null` but no other
  // condition matched would silently fall through into the main-app Stack.
  if (session) {
    console.log('[ROUTING] -> Branch 6: Main app (tabs)');
    return (
      <ThemeProvider value={theme}>
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="modal" options={{ presentation: 'modal', title: 'Modal', animation: 'fade_from_bottom' }} />
          <Stack.Screen name="match-profile" options={{ presentation: 'modal', animation: 'fade_from_bottom' }} />
          <Stack.Screen name="chat/[conversationId]" options={{ headerShown: true, title: 'Chat', animation: 'slide_from_right' }} />
          <Stack.Screen name="verification" options={{ presentation: 'modal', animation: 'fade_from_bottom' }} />
          <Stack.Screen name="wali-setup" options={{ presentation: 'modal', animation: 'fade_from_bottom' }} />
          <Stack.Screen name="wali-confirm" options={{ presentation: 'modal', animation: 'fade_from_bottom' }} />
          <Stack.Screen name="settings" options={{ animation: 'slide_from_right' }} />
          <Stack.Screen name="report" options={{ presentation: 'modal', animation: 'fade_from_bottom' }} />
          <Stack.Screen name="appeal" options={{ presentation: 'modal', animation: 'fade_from_bottom' }} />
          <Stack.Screen name="video-call" options={{ presentation: 'fullScreenModal', animation: 'fade' }} />
        </Stack>
        <StatusBar style="auto" />
      </ThemeProvider>
    );
  }

  // Defensive fallback — should be unreachable because branch 2 already
  // returns the auth stack when !session, but if any race let us reach
  // here with session=null, render the auth stack rather than fall through
  // to the main-app default. Mirrors branch 2 verbatim.
  console.log('[ROUTING] -> Defensive fallback: Auth stack (unexpected — investigate)');
  return (
    <ThemeProvider value={theme}>
      <Stack
        screenOptions={{ headerShown: false }}
        initialRouteName={onboardingSeen ? '(auth)' : 'onboarding'}
      >
        <Stack.Screen name="onboarding" />
        <Stack.Screen name="(auth)" />
      </Stack>
      <StatusBar style="auto" />
    </ThemeProvider>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <AuthProvider>
        <NotificationProvider>
          <AppThemeProvider>
            <RootLayoutNav />
          </AppThemeProvider>
        </NotificationProvider>
      </AuthProvider>
    </GestureHandlerRootView>
  );
}
