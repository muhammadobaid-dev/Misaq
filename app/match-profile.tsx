import React, { useCallback } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useAuth } from '@/contexts/auth';
import { getMatchProfile, setMatchNeedsRefresh } from '@/lib/match-profile-store';
import { blockUser, showActionMenu } from '@/lib/report-service';
import { MatchProfileContent } from '@/components/matching/match-profile-content';

export default function MatchProfileScreen() {
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];
  const router = useRouter();
  const { user } = useAuth();

  const { profile, score } = getMatchProfile();

  const handleMenu = useCallback(() => {
    if (!profile || !user?.id) return;
    showActionMenu('Options', [
      {
        label: 'Report',
        onPress: () =>
          router.push({
            pathname: '/report',
            params: {
              reportedUserId: profile.id,
              reportedUserName: profile.full_name ?? '',
              context: 'profile',
            },
          } as any),
      },
      {
        label: 'Block',
        destructive: true,
        onPress: () =>
          Alert.alert(
            `Block ${profile.full_name ?? 'this person'}?`,
            'They will no longer be able to see your profile or contact you.',
            [
              { text: 'Cancel', style: 'cancel' },
              {
                text: 'Block',
                style: 'destructive',
                onPress: async () => {
                  await blockUser(user.id, profile.id);
                  setMatchNeedsRefresh();
                  router.back();
                },
              },
            ]
          ),
      },
    ]);
  }, [profile, user?.id, router]);

  if (!profile) {
    return (
      <ThemedView style={styles.centered}>
        <ThemedText>Profile not available.</ThemedText>
      </ThemedView>
    );
  }

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
      {/* Header */}
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.closeButton}>
          <Ionicons name="close" size={28} color={colors.text} />
        </Pressable>
        <ThemedText type="defaultSemiBold" style={styles.headerTitle}>Profile</ThemedText>
        <Pressable onPress={handleMenu} style={styles.closeButton}>
          <Ionicons name="ellipsis-vertical" size={22} color={colors.text} />
        </Pressable>
      </View>

      <MatchProfileContent profile={profile} score={score} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  closeButton: {
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 17,
  },
});
