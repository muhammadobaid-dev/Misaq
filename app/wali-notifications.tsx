import React, { useCallback, useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Switch, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useAuth } from '@/contexts/auth';
import {
  getNotificationPreferences,
  updateNotificationPreferences,
  type NotificationPreferences,
  DEFAULT_PREFERENCES,
} from '@/lib/notification-service';

export default function WaliNotificationsScreen() {
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme ?? 'light'];
  const { user } = useAuth();

  const [notifPrefs, setNotifPrefs] = useState<NotificationPreferences>(DEFAULT_PREFERENCES);

  useEffect(() => {
    if (!user) return;
    getNotificationPreferences(user.id).then(setNotifPrefs);
  }, [user]);

  const handleToggleNotif = useCallback(
    async (key: keyof NotificationPreferences, value: boolean) => {
      if (!user) return;
      const updated = { ...notifPrefs, [key]: value };
      setNotifPrefs(updated);
      try {
        await updateNotificationPreferences(user.id, updated);
      } catch {
        setNotifPrefs(notifPrefs);
        Alert.alert('Error', 'Failed to update notification settings.');
      }
    },
    [user, notifPrefs]
  );

  return (
    <ThemedView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <ThemedView style={[styles.card, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
          <NotifToggle
            label="Ward's Chat Messages"
            value={notifPrefs.new_message}
            onToggle={(v) => handleToggleNotif('new_message', v)}
            colors={colors}
          />
          <NotifToggle
            label="New Match Found"
            value={notifPrefs.mutual_match}
            onToggle={(v) => handleToggleNotif('mutual_match', v)}
            colors={colors}
          />
          <NotifToggle
            label="Video Call Alerts"
            value={notifPrefs.strong_match}
            onToggle={(v) => handleToggleNotif('strong_match', v)}
            colors={colors}
          />
        </ThemedView>
      </ScrollView>
    </ThemedView>
  );
}

function NotifToggle({ label, value, onToggle, colors }: {
  label: string;
  value: boolean;
  onToggle: (v: boolean) => void;
  colors: typeof Colors.light;
}) {
  return (
    <View style={styles.notifRow}>
      <ThemedText style={styles.notifLabel}>{label}</ThemedText>
      <Switch
        value={value}
        onValueChange={onToggle}
        trackColor={{ false: colors.border, true: colors.tint }}
        thumbColor={colors.onAccent}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 32,
  },
  card: {
    borderRadius: 12,
    padding: 16,
    marginTop: 16,
    borderWidth: 1,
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
});
