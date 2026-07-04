import React, { useCallback, useState } from 'react';
import { Alert, Modal, ScrollView, Pressable, StyleSheet, Switch, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { PressableScale } from '@/components/ui/pressable-scale';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useAuth } from '@/contexts/auth';
import { useTheme } from '@/contexts/theme';
import { exportUserData } from '@/lib/data-export-service';

export default function SettingsScreen() {
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme ?? 'light'];
  const router = useRouter();
  const { user, forceSignOut } = useAuth();
  const { scheme, setThemePreference } = useTheme();

  const [exporting, setExporting] = useState(false);
  const [showSignOutModal, setShowSignOutModal] = useState(false);

  const handleExportData = useCallback(async () => {
    if (!user) return;
    setExporting(true);
    try {
      await exportUserData(user.id);
    } catch (e: any) {
      Alert.alert('Export Failed', e.message || 'Failed to export data.');
    } finally {
      setExporting(false);
    }
  }, [user]);

  const handleSignOut = useCallback(() => {
    console.log('[Settings] Sign out tapped');
    setShowSignOutModal(true);
  }, []);

  const confirmSignOut = useCallback(() => {
    console.log('[Settings] Sign out confirmed');
    setShowSignOutModal(false);
    forceSignOut();
    // Defensive: even though forceSignOut's sync state clears trigger a root
    // re-render to the auth Stack, some devices have shown the Settings screen
    // sticking on top until the user pressed back. Explicit navigation forces
    // the swap.
    router.replace('/(auth)/welcome' as any);
  }, [forceSignOut, router]);

  return (
    <ThemedView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Appearance — single Dark mode toggle. The switch reflects the resolved
            scheme so users previously on 'system' see a state that matches what
            they're actually looking at. Toggling writes an explicit preference. */}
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

        {/* Preferences — Notifications moved to a sub-screen to keep this card focused. */}
        <ThemedView style={[styles.card, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
          <ThemedText type="defaultSemiBold" style={styles.cardTitle}>Preferences</ThemedText>

          <Pressable
            style={[styles.securityRow, { borderColor: colors.border }]}
            onPress={() => router.push('/settings/notifications' as any)}
          >
            <ThemedText style={styles.securityRowText}>Notifications</ThemedText>
            <Ionicons name="chevron-forward" size={18} color={colors.icon} />
          </Pressable>
        </ThemedView>

        <ThemedView style={[styles.card, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
          <ThemedText type="defaultSemiBold" style={styles.cardTitle}>Account Security</ThemedText>

          <Pressable
            style={[styles.securityRow, { borderColor: colors.border }]}
            onPress={() => router.push('/settings/change-password' as any)}
          >
            <ThemedText style={styles.securityRowText}>Change Password</ThemedText>
            <Ionicons name="chevron-forward" size={18} color={colors.icon} />
          </Pressable>

          <Pressable
            style={[styles.securityRow, { borderColor: colors.border }]}
            onPress={() => router.push('/settings/change-email' as any)}
          >
            <ThemedText style={styles.securityRowText}>Change Email</ThemedText>
            <Ionicons name="chevron-forward" size={18} color={colors.icon} />
          </Pressable>
        </ThemedView>

        <ThemedView style={[styles.card, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
          <ThemedText type="defaultSemiBold" style={styles.cardTitle}>Account</ThemedText>

          <Pressable
            onPress={handleExportData}
            disabled={exporting}
            style={[styles.accountButton, { borderColor: colors.tint }]}
          >
            <Ionicons name="download-outline" size={20} color={colors.tint} />
            <ThemedText style={[styles.accountButtonText, { color: colors.tint }]}>
              {exporting ? 'Exporting...' : 'Export My Data'}
            </ThemedText>
          </Pressable>

          <Pressable
            onPress={() => router.push('/settings/delete-account' as any)}
            style={[styles.accountButton, { borderColor: colors.error }]}
          >
            <Ionicons name="trash-outline" size={20} color={colors.error} />
            <ThemedText style={[styles.accountButtonText, { color: colors.error }]}>
              Delete Account
            </ThemedText>
          </Pressable>
        </ThemedView>

        <Pressable
          onPress={handleSignOut}
          style={({ pressed }) => [styles.signOutButton, { borderColor: colors.error }, pressed && { opacity: 0.7 }]}
        >
          <ThemedText style={[styles.signOutText, { color: colors.error }]}>Sign Out</ThemedText>
        </Pressable>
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
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    // Big bottom pad: this screen has no SafeAreaView, so without extra space
    // the Sign Out button at the bottom would land in the Android edge-to-edge
    // nav-bar zone / iOS home-indicator zone, where taps go to the OS instead
    // of React. Pushing it well above that area keeps the button tappable.
    paddingBottom: 100,
  },
  card: {
    borderRadius: 12,
    padding: 16,
    marginTop: 16,
    borderWidth: 1,
    boxShadow: '0 2px 8px rgba(0,0,0,0.05)',
  },
  cardTitle: {
    marginBottom: 12,
  },
  securityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
    marginBottom: 8,
  },
  securityRowText: {
    fontSize: 15,
    fontWeight: '500',
  },
  notifRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
  },
  notifLabel: {
    fontSize: 15,
    flex: 1,
  },
  accountButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 8,
    paddingVertical: 12,
    paddingHorizontal: 16,
    marginTop: 8,
  },
  accountButtonText: {
    fontSize: 15,
    fontWeight: '600',
  },
  signOutButton: {
    marginTop: 32,
    marginBottom: 16,
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 1.5,
    alignItems: 'center',
  },
  signOutText: {
    fontSize: 16,
    fontWeight: '600',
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
