import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { PressableScale } from '@/components/ui/pressable-scale';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useAuth } from '@/contexts/auth';
import { useTheme } from '@/contexts/theme';
import { supabase } from '@/lib/supabase';

export default function WaliSettingsScreen() {
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];
  const router = useRouter();
  const { user, waliRecord, forceSignOut, isMatch, switchRole } = useAuth();
  const { scheme, setThemePreference } = useTheme();

  const [wardName, setWardName] = useState<string | null>(null);
  const [showSignOutModal, setShowSignOutModal] = useState(false);

  useEffect(() => {
    if (!user) return;
    if (waliRecord?.ward_user_id) {
      supabase
        .from('profiles')
        .select('full_name')
        .eq('id', waliRecord.ward_user_id)
        .single()
        .then(({ data }) => {
          if (data) setWardName(data.full_name);
        });
    }
  }, [user, waliRecord]);

  const handleSignOut = useCallback(() => {
    console.log('[WaliSettings] Sign out tapped');
    setShowSignOutModal(true);
  }, []);

  const confirmSignOut = useCallback(async () => {
    console.log('[WaliSettings] Sign out confirmed');
    setShowSignOutModal(false);
    await forceSignOut();
    // Defensive: explicit navigation in case the root-layout Stack swap
    // doesn't unmount this screen on its own.
    router.replace('/(auth)/welcome' as any);
  }, [forceSignOut, router]);

  const isVerified = waliRecord?.wali_verification_status === 'verified';
  const appVersion = Constants.expoConfig?.version ?? '1.0.0';

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <ThemedText type="title" style={styles.title}>Settings</ThemedText>

        {/* Guardian Info */}
        <ThemedView style={[styles.card, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
          <ThemedText type="defaultSemiBold" style={styles.cardTitle}>Guardian Info</ThemedText>

          {/* Wali Photo + Name */}
          <View style={styles.photoRow}>
            {waliRecord?.photo_url ? (
              <Image source={{ uri: waliRecord.photo_url }} style={styles.waliPhoto} contentFit="cover" />
            ) : (
              <View style={[styles.waliPhotoPlaceholder, { backgroundColor: colors.tint }]}>
                <Ionicons name="person" size={28} color={colors.onAccent} />
              </View>
            )}
            <View style={styles.photoInfo}>
              <View style={styles.nameRow}>
                <ThemedText type="defaultSemiBold" style={styles.waliName}>
                  {waliRecord?.name ?? 'Guardian'}
                </ThemedText>
                {isVerified && (
                  <View style={styles.verifiedBadge}>
                    <Ionicons name="checkmark-circle" size={16} color={colors.verified} />
                    <ThemedText style={[styles.verifiedText, { color: colors.verified }]}>Verified</ThemedText>
                  </View>
                )}
              </View>
              <ThemedText style={[styles.waliRelation, { color: colors.icon }]}>
                {waliRecord?.relationship ?? 'Guardian'} of {wardName ?? 'ward'}
              </ThemedText>
            </View>
          </View>

          <View style={[styles.divider, { backgroundColor: colors.border }]} />

          <View style={styles.infoRow}>
            <ThemedText style={[styles.infoLabel, { color: colors.icon }]}>Ward</ThemedText>
            <ThemedText>{wardName ?? 'Loading...'}</ThemedText>
          </View>

          {/* Edit Profile */}
          <Pressable
            style={[styles.editProfileButton, { borderColor: colors.tint }]}
            onPress={() => router.push('/wali-onboarding?editMode=true' as any)}
          >
            <Ionicons name="create-outline" size={18} color={colors.tint} />
            <ThemedText style={[styles.editProfileText, { color: colors.tint }]}>Edit Profile</ThemedText>
          </Pressable>
        </ThemedView>

        {/* Notifications */}
        <ThemedView style={[styles.card, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
          <ThemedText type="defaultSemiBold" style={styles.cardTitle}>Notifications</ThemedText>
          <Pressable
            style={[styles.appearanceRow, { borderColor: colors.border }]}
            onPress={() => router.push('/wali-notifications' as any)}
          >
            <ThemedText style={styles.appearanceRowText}>Notifications</ThemedText>
            <Ionicons name="chevron-forward" size={18} color={colors.icon} />
          </Pressable>
        </ThemedView>

        {/* Appearance — single Dark mode toggle. Switch reflects resolved scheme. */}
        <ThemedView style={[styles.card, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
          <ThemedText type="defaultSemiBold" style={styles.cardTitle}>Appearance</ThemedText>
          <View style={styles.notifRow}>
            <ThemedText style={styles.notifLabel}>Dark mode</ThemedText>
            <Switch
              value={scheme === 'dark'}
              onValueChange={(v) => setThemePreference(v ? 'dark' : 'light')}
              trackColor={{ false: colors.border, true: colors.tint }}
              thumbColor={colors.onAccent}
            />
          </View>
        </ThemedView>

        {/* About */}
        <ThemedView style={[styles.card, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
          <ThemedText type="defaultSemiBold" style={styles.cardTitle}>About</ThemedText>
          <ThemedText style={[styles.aboutText, { color: colors.icon }]}>
            Misaq — The Sacred Covenant App
          </ThemedText>
        </ThemedView>

        {/* Switch Role */}
        {isMatch && (
          <Pressable
            onPress={() => switchRole()}
            style={[styles.switchRoleButton, { borderColor: colors.tint }]}
          >
            <Ionicons name="swap-horizontal" size={20} color={colors.tint} />
            <ThemedText style={[styles.switchRoleText, { color: colors.tint }]}>
              Switch to Match Account
            </ThemedText>
          </Pressable>
        )}

        {/* Sign Out */}
        <Pressable
          onPress={handleSignOut}
          style={({ pressed }) => [
            styles.signOutButton,
            { borderColor: colors.error },
            pressed && { opacity: 0.7 },
          ]}
        >
          <ThemedText style={[styles.signOutText, { color: colors.error }]}>Sign Out</ThemedText>
        </Pressable>

        {/* Version */}
        <ThemedText style={[styles.versionText, { color: colors.icon }]}>Version {appVersion}</ThemedText>
      </ScrollView>

      {/* Custom sign-out confirmation modal — Alert.alert is invisible on some
          Samsung Android production builds, so we render our own modal here. */}
      <Modal
        visible={showSignOutModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowSignOutModal(false)}
      >
        <Pressable style={styles.modalOverlay} onPress={() => setShowSignOutModal(false)}>
          <Pressable
            style={[styles.modalCard, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}
            onPress={(e) => e.stopPropagation()}
          >
            <ThemedText style={styles.modalTitle}>Sign Out?</ThemedText>
            <ThemedText style={[styles.modalMessage, { color: colors.icon }]}>
              Are you sure you want to sign out?
            </ThemedText>
            <View style={styles.modalButtonRow}>
              <PressableScale
                onPress={() => setShowSignOutModal(false)}
                hapticStyle="light"
                scaleTo={0.97}
                style={[styles.modalButton, styles.modalCancelButton, { borderColor: colors.border }]}
              >
                <ThemedText style={[styles.modalCancelText, { color: colors.text }]}>Cancel</ThemedText>
              </PressableScale>
              <PressableScale
                onPress={confirmSignOut}
                hapticStyle="medium"
                scaleTo={0.97}
                style={[styles.modalButton, { backgroundColor: colors.error }]}
              >
                <ThemedText style={[styles.modalSignOutText, { color: colors.onAccent }]}>Sign Out</ThemedText>
              </PressableScale>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  scrollContent: { padding: 16, paddingBottom: 32 },
  title: { marginBottom: 20 },
  card: { borderRadius: 12, padding: 16, marginBottom: 16, borderWidth: 1, boxShadow: '0 2px 8px rgba(0,0,0,0.05)' },
  cardTitle: { marginBottom: 12 },

  // Wali photo section
  photoRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  waliPhoto: { width: 60, height: 60, borderRadius: 30 },
  waliPhotoPlaceholder: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoInfo: { marginLeft: 14, flex: 1 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  waliName: { fontSize: 17 },
  waliRelation: { fontSize: 14, marginTop: 2 },
  verifiedBadge: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  verifiedText: { fontSize: 12, fontWeight: '600' },
  divider: { height: StyleSheet.hairlineWidth, marginVertical: 12 },

  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 6,
  },
  infoLabel: { flex: 1 },

  // Edit Profile
  editProfileButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 12,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  editProfileText: { fontSize: 15, fontWeight: '600' },

  notifRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
  },
  notifLabel: { fontSize: 15, flex: 1 },
  appearanceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
    marginBottom: 8,
  },
  appearanceRowText: { fontSize: 15, fontWeight: '500' },
  aboutText: { fontSize: 15, lineHeight: 22 },
  switchRoleButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 16,
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 1.5,
  },
  switchRoleText: { fontSize: 16, fontWeight: '600' },
  signOutButton: {
    marginTop: 16,
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 1.5,
    alignItems: 'center',
  },
  signOutText: { fontSize: 16, fontWeight: '600' },
  versionText: {
    textAlign: 'center',
    fontSize: 12,
    marginTop: 16,
  },
  // Custom sign-out modal — replaces Alert.alert for cross-device reliability.
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  modalCard: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 16,
    borderCurve: 'continuous',
    borderWidth: 1,
    padding: 24,
    boxShadow: '0 12px 32px rgba(0,0,0,0.25)',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 8,
  },
  modalMessage: {
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 20,
  },
  modalButtonRow: {
    flexDirection: 'row',
    gap: 12,
  },
  modalButton: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCancelButton: {
    backgroundColor: 'transparent',
    borderWidth: 1,
  },
  modalCancelText: {
    fontSize: 15,
    fontWeight: '600',
  },
  modalSignOutText: {
    fontSize: 15,
    fontWeight: '600',
  },
});
