import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useAuth } from '@/contexts/auth';
import { supabase } from '@/lib/supabase';
import { getLatestWarning, ACTION_LABELS, type Warning } from '@/lib/warning-service';
import {
  getPendingDeletion,
  cancelDeletion,
  type AccountDeletion,
} from '@/lib/account-deletion-service';

const STATUS_CONFIG = {
  paused: {
    icon: 'pause-circle' as const,
    title: 'Account Paused',
    description: 'Your account has been temporarily paused due to a policy violation.',
  },
  suspended: {
    icon: 'warning' as const,
    title: 'Account Suspended',
    description: 'Your account has been suspended due to repeated policy violations.',
  },
  banned: {
    icon: 'ban' as const,
    title: 'Account Permanently Suspended',
    description: 'Your account has been permanently suspended due to serious policy violations.',
  },
  deleting: {
    icon: 'trash-outline' as const,
    title: 'Account Deletion Scheduled',
    description: 'Your account is scheduled for permanent deletion.',
  },
};

export default function AccountRestrictedScreen() {
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];
  const router = useRouter();
  const { user, profile, refreshProfile, forceSignOut } = useAuth();

  const [warning, setWarning] = useState<Warning | null>(null);
  const [deletion, setDeletion] = useState<AccountDeletion | null>(null);
  const [loading, setLoading] = useState(true);
  const [cancelling, setCancelling] = useState(false);

  const status = profile?.account_status ?? 'paused';
  const isDeleting = status === 'deleting';
  const config = STATUS_CONFIG[status as keyof typeof STATUS_CONFIG] ?? STATUS_CONFIG.paused;
  const statusIconColors: Record<string, string> = {
    paused: colors.warning,
    suspended: colors.error,
    banned: colors.error,
    deleting: colors.error,
  };
  const statusIconColor = statusIconColors[status] ?? colors.warning;

  useEffect(() => {
    if (!user?.id) return;

    if (isDeleting) {
      getPendingDeletion(user.id).then((d) => {
        setDeletion(d);
        setLoading(false);
      });
    } else {
      getLatestWarning(user.id).then((w) => {
        setWarning(w);
        setLoading(false);
      });
    }
  }, [user?.id, isDeleting]);

  const handleAppeal = useCallback(() => {
    if (!warning) return;
    router.push({
      pathname: '/appeal',
      params: {
        warningId: warning.id,
        reason: warning.reason,
        actionTaken: warning.action_taken,
        ...(warning.action_expires_at ? { expiresAt: warning.action_expires_at } : {}),
      },
    } as any);
  }, [warning, router]);

  const handleCancelDeletion = useCallback(async () => {
    if (!user?.id) return;
    setCancelling(true);
    try {
      await cancelDeletion(user.id);
      await refreshProfile();
    } catch {
      setCancelling(false);
    }
  }, [user?.id, refreshProfile]);

  const formatDate = (dateStr: string) =>
    new Date(dateStr).toLocaleDateString([], {
      month: 'long',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.iconContainer}>
          <Ionicons name={config.icon} size={80} color={statusIconColor} />
        </View>

        <ThemedText type="title" style={styles.title}>
          {config.title}
        </ThemedText>

        <ThemedText style={[styles.description, { color: colors.icon }]}>
          {config.description}
        </ThemedText>

        {/* ─── Deleting status ─────────────────────────────────── */}
        {isDeleting && !loading && deletion && (
          <>
            <ThemedView style={[styles.infoCard, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
              <ThemedText type="defaultSemiBold" style={styles.infoLabel}>
                Permanent Deletion Date
              </ThemedText>
              <ThemedText style={styles.infoValue}>
                {formatDate(deletion.scheduled_for)}
              </ThemedText>

              {deletion.reason && (
                <>
                  <ThemedText type="defaultSemiBold" style={[styles.infoLabel, { marginTop: 12 }]}>
                    Reason
                  </ThemedText>
                  <ThemedText style={styles.infoValue}>
                    {deletion.reason}
                  </ThemedText>
                </>
              )}
            </ThemedView>

            <ThemedView style={[styles.appealStatus, { backgroundColor: colors.warningSurface, borderColor: colors.warningBorder }]}>
              <Ionicons name="time" size={20} color={colors.warning} />
              <ThemedText style={[styles.appealStatusText, { color: colors.warning }]}>
                You have 30 days to cancel this deletion. After that, all your data will be permanently removed.
              </ThemedText>
            </ThemedView>

            <Pressable
              style={[styles.appealButton, { backgroundColor: colors.tint }]}
              onPress={handleCancelDeletion}
              disabled={cancelling}
            >
              {cancelling ? (
                <ActivityIndicator color={colors.onAccent} />
              ) : (
                <ThemedText style={[styles.appealButtonText, { color: colors.onAccent }]}>Cancel Deletion</ThemedText>
              )}
            </Pressable>
          </>
        )}

        {/* ─── Warning/restriction status ─────────────────────── */}
        {!isDeleting && (
          <>
            {/* Restriction end date */}
            {profile?.account_status_until && status !== 'banned' && (
              <ThemedView style={[styles.infoCard, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
                <ThemedText type="defaultSemiBold" style={styles.infoLabel}>
                  Restriction Ends
                </ThemedText>
                <ThemedText style={styles.infoValue}>
                  {formatDate(profile.account_status_until)}
                </ThemedText>
              </ThemedView>
            )}

            {/* Warning details */}
            {!loading && warning && (
              <ThemedView style={[styles.infoCard, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
                <ThemedText type="defaultSemiBold" style={styles.infoLabel}>
                  Reason
                </ThemedText>
                <ThemedText style={styles.infoValue}>{warning.reason}</ThemedText>

                <ThemedText type="defaultSemiBold" style={[styles.infoLabel, { marginTop: 12 }]}>
                  Action
                </ThemedText>
                <ThemedText style={styles.infoValue}>
                  {ACTION_LABELS[warning.action_taken] || warning.action_taken}
                </ThemedText>

                {warning.created_at && (
                  <>
                    <ThemedText type="defaultSemiBold" style={[styles.infoLabel, { marginTop: 12 }]}>
                      Date Issued
                    </ThemedText>
                    <ThemedText style={styles.infoValue}>
                      {formatDate(warning.created_at)}
                    </ThemedText>
                  </>
                )}
              </ThemedView>
            )}

            {/* Appeal status or button */}
            {warning?.appealed && warning.appeal_status === 'pending' ? (
              <ThemedView style={[styles.appealStatus, { backgroundColor: colors.warningSurface, borderColor: colors.warningBorder }]}>
                <Ionicons name="time" size={20} color={colors.warning} />
                <ThemedText style={[styles.appealStatusText, { color: colors.warning }]}>
                  Your appeal is under review. Our team will respond within 48 hours.
                </ThemedText>
              </ThemedView>
            ) : warning?.appeal_status === 'upheld' ? (
              <ThemedView style={[styles.appealStatus, { backgroundColor: colors.error + '15', borderColor: colors.error + '15' }]}>
                <Ionicons name="close-circle" size={20} color={colors.error} />
                <ThemedText style={[styles.appealStatusText, { color: colors.error }]}>
                  Your appeal was reviewed and the decision was upheld.
                </ThemedText>
              </ThemedView>
            ) : !warning?.appealed ? (
              <Pressable
                style={[styles.appealButton, { backgroundColor: colors.tint }]}
                onPress={handleAppeal}
                disabled={!warning}
              >
                <ThemedText style={[styles.appealButtonText, { color: colors.onAccent }]}>Appeal This Decision</ThemedText>
              </Pressable>
            ) : null}
          </>
        )}

        {/* Sign out */}
        <Pressable
          style={[styles.signOutButton, { borderColor: colors.border }]}
          onPress={() => forceSignOut()}
        >
          <ThemedText style={[styles.signOutText, { color: colors.icon }]}>Sign Out</ThemedText>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  content: {
    padding: 24,
    paddingTop: 48,
    alignItems: 'center',
  },
  iconContainer: {
    marginBottom: 24,
  },
  title: {
    textAlign: 'center',
    marginBottom: 12,
  },
  description: {
    textAlign: 'center',
    fontSize: 15,
    lineHeight: 22,
    marginBottom: 24,
    paddingHorizontal: 16,
  },
  infoCard: {
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    width: '100%',
    marginBottom: 16,
  },
  infoLabel: {
    fontSize: 13,
    opacity: 0.7,
  },
  infoValue: {
    fontSize: 15,
    marginTop: 2,
  },
  appealStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    width: '100%',
    marginTop: 8,
  },
  appealStatusText: {
    flex: 1,
    fontSize: 14,
    lineHeight: 20,
  },
  appealButton: {
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
    width: '100%',
    marginTop: 8,
  },
  appealButtonText: {
    fontSize: 17,
    fontWeight: '600',
  },
  signOutButton: {
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
    width: '100%',
    marginTop: 16,
    borderWidth: 1,
  },
  signOutText: {
    fontSize: 17,
    fontWeight: '600',
  },
});
