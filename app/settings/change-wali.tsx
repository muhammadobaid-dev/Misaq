import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useAuth } from '@/contexts/auth';
import { getWaliForWard, deleteWali, type WaliRecord } from '@/lib/wali-service';
import { WALI_RELATIONSHIP_OPTIONS } from '@/lib/profile-schemas';

function getRelationshipLabel(value: string): string {
  const option = WALI_RELATIONSHIP_OPTIONS.find((o) => o.value === value);
  return option?.label ?? value;
}

export default function ChangeWaliScreen() {
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];
  const router = useRouter();
  const { user, refreshProfile } = useAuth();

  const [waliRecord, setWaliRecord] = useState<WaliRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [changing, setChanging] = useState(false);

  useEffect(() => {
    if (!user) return;
    getWaliForWard(user.id).then((record) => {
      setWaliRecord(record);
      setLoading(false);
    });
  }, [user]);

  const handleChangeWali = useCallback(() => {
    Alert.alert(
      'Change Wali',
      'This will remove your current wali and let you invite a new one. Your current wali will lose access to conversations. Are you sure?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Change',
          style: 'destructive',
          onPress: async () => {
            if (!user) return;
            setChanging(true);
            try {
              await deleteWali(user.id);
              await refreshProfile();
              // Auth-refresh-before-navigation pattern (from verification.tsx)
              // Small delay to let React flush state and re-render the root layout Stack
              setTimeout(() => {
                router.replace('/wali-setup?mode=change' as any);
              }, 200);
            } catch (e: any) {
              Alert.alert('Error', e.message || String(e));
              setChanging(false);
            }
          },
        },
      ]
    );
  }, [user, refreshProfile, router]);

  if (loading) {
    return (
      <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]} edges={['bottom']}>
        <ThemedView style={styles.centered}>
          <ActivityIndicator size="large" color={colors.tint} />
        </ThemedView>
      </SafeAreaView>
    );
  }

  if (!waliRecord) {
    return (
      <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]} edges={['bottom']}>
        <ThemedView style={styles.centered}>
          <ThemedText>No wali record found.</ThemedText>
        </ThemedView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]} edges={['bottom']}>
      <ThemedView style={styles.container}>
        <ThemedText style={[styles.description, { color: colors.icon }]}>
          Your current wali is shown below. Changing your wali will remove their access to your conversations.
        </ThemedText>

        {/* Current wali info card */}
        <View style={[styles.card, { borderColor: colors.border, backgroundColor: colors.background }]}>
          <View style={styles.cardRow}>
            <View style={[styles.iconCircle, { backgroundColor: colors.tint + '15' }]}>
              <Ionicons name="shield-checkmark" size={24} color={colors.tint} />
            </View>
            <View style={styles.cardInfo}>
              <ThemedText type="defaultSemiBold" style={styles.cardName}>
                {waliRecord.name}
              </ThemedText>
              <ThemedText style={[styles.cardDetail, { color: colors.icon }]}>
                {getRelationshipLabel(waliRecord.relationship)}
              </ThemedText>
              <ThemedText style={[styles.cardDetail, { color: colors.icon }]}>
                {waliRecord.email}
              </ThemedText>
            </View>
          </View>

          <View style={[styles.statusRow, { backgroundColor: waliRecord.status === 'confirmed' ? colors.success + '15' : colors.amber + '15' }]}>
            <View style={[styles.statusDot, { backgroundColor: waliRecord.status === 'confirmed' ? colors.success : colors.amber }]} />
            <ThemedText style={[styles.statusText, { color: waliRecord.status === 'confirmed' ? colors.success : colors.amber }]}>
              {waliRecord.status === 'confirmed' ? 'Confirmed' : waliRecord.status === 'pending' ? 'Pending' : 'Declined'}
            </ThemedText>
          </View>
        </View>

        {/* Change wali button */}
        <Pressable
          style={[styles.changeButton, { borderColor: colors.error, opacity: changing ? 0.6 : 1 }]}
          onPress={handleChangeWali}
          disabled={changing}
        >
          {changing ? (
            <ActivityIndicator color={colors.error} />
          ) : (
            <ThemedText style={[styles.changeButtonText, { color: colors.error }]}>Change Wali</ThemedText>
          )}
        </Pressable>
      </ThemedView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  container: {
    flex: 1,
    padding: 24,
  },
  description: {
    fontSize: 15,
    lineHeight: 22,
    marginBottom: 24,
  },
  card: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
    gap: 16,
  },
  cardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardInfo: {
    flex: 1,
  },
  cardName: {
    fontSize: 16,
  },
  cardDetail: {
    fontSize: 14,
    marginTop: 2,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  statusText: {
    fontSize: 13,
    fontWeight: '600',
  },
  changeButton: {
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 24,
    borderWidth: 1.5,
  },
  changeButtonText: {
    fontSize: 17,
    fontWeight: '600',
  },
});
