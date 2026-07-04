import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { Redirect, Stack, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ProfileSetupProvider, useProfileSetup } from '@/contexts/profile-setup';
import { ProgressBar } from '@/components/profile-setup/progress-bar';
import { ThemedText } from '@/components/themed-text';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { Colors } from '@/constants/theme';
import { useAuth } from '@/contexts/auth';

const STEP_SLUGS = ['basic', 'religion', 'appearance', 'personal', 'about', 'intentions', 'preferences', 'wali', 'photo'];

function ProfileSetupContent() {
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];
  const router = useRouter();
  const { currentStep, gender } = useProfileSetup();
  const { forceSignOut } = useAuth();

  const goToPreviousStep = () => {
    let prevStep = currentStep - 1;
    // Men skip wali (step 8) — jump back to step 7
    if (gender === 'male' && prevStep === 8) prevStep = 7;
    const slug = STEP_SLUGS[prevStep - 1];
    router.replace(`/(profile-setup)/step-${prevStep}-${slug}` as any);
  };

  const handleSignOut = () => {
    Alert.alert(
      'Sign Out',
      'Are you sure you want to go back? You will need to sign in again.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Sign Out', style: 'destructive', onPress: () => forceSignOut() },
      ]
    );
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <ProgressBar />
      {currentStep === 1 && (
        <View style={styles.backRow}>
          <Pressable style={styles.backButton} onPress={handleSignOut}>
            <ThemedText style={[styles.backText, { color: colors.tint }]}>
              {"← Back"}
            </ThemedText>
          </Pressable>
        </View>
      )}
      {currentStep > 1 && (
        <View style={styles.backRow}>
          <Pressable style={styles.backButton} onPress={goToPreviousStep}>
            <ThemedText style={[styles.backText, { color: colors.tint }]}>
              {"← Back"}
            </ThemedText>
          </Pressable>
        </View>
      )}
      <Stack
        initialRouteName="index"
        screenOptions={{
          headerShown: false,
          animation: 'slide_from_right',
        }}
      />
    </SafeAreaView>
  );
}

export default function ProfileSetupLayout() {
  // Guard against file-based routing mounting this layout when there's no
  // session — root _layout's conditional Stack doesn't always prevent it.
  const { session } = useAuth();
  if (!session) {
    return <Redirect href="/(auth)/welcome" />;
  }
  return (
    <ProfileSetupProvider>
      <ProfileSetupContent />
    </ProfileSetupProvider>
  );
}

const styles = StyleSheet.create({
  backRow: {
    paddingHorizontal: 24,
    paddingVertical: 8,
  },
  backButton: {
    alignSelf: 'flex-start',
  },
  backText: {
    fontSize: 16,
    fontWeight: '600',
  },
});
