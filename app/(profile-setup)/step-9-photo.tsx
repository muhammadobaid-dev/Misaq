import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { PressableScale } from '@/components/ui/pressable-scale';
import { StepHeader } from '@/components/profile-setup/step-header';
import { useProfileSetup } from '@/contexts/profile-setup';
import { useAuth } from '@/contexts/auth';
import {
  pickAndUploadPhoto,
  takeAndUploadPhoto,
  updatePhotoUrls,
} from '@/lib/photo-service';

export default function Step9PhotoScreen() {
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];
  const { profileData, saveStep, setCurrentStep, isSaving } = useProfileSetup();
  const { user } = useAuth();

  const [photoUrl, setPhotoUrl] = useState<string | null>(
    profileData.photo_urls?.[0] ?? null
  );
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    setCurrentStep(9);
  }, [setCurrentStep]);

  const handleTakePhoto = async () => {
    if (!user) return;
    try {
      setUploading(true);
      const url = await takeAndUploadPhoto(user.id);
      if (url) {
        await updatePhotoUrls(user.id, [url]);
        setPhotoUrl(url);
      }
    } catch (err: any) {
      Alert.alert('Upload Failed', err.message);
    } finally {
      setUploading(false);
    }
  };

  const handlePickPhoto = async () => {
    if (!user) return;
    try {
      setUploading(true);
      const url = await pickAndUploadPhoto(user.id);
      if (url) {
        await updatePhotoUrls(user.id, [url]);
        setPhotoUrl(url);
      }
    } catch (err: any) {
      Alert.alert('Upload Failed', err.message);
    } finally {
      setUploading(false);
    }
  };

  const handleComplete = async () => {
    try {
      await saveStep(9, {});
    } catch (e: any) {
      Alert.alert('Error', e.message ?? 'Failed to save. Please try again.');
    }
  };

  return (
    <ThemedView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <StepHeader
          icon="camera-outline"
          title="Add your photo"
          subtitle="One clear photo of you. You can change it anytime."
        />

        <View style={[styles.photoFrame, { borderColor: colors.tint }]}>
          {photoUrl ? (
            <Image
              source={{ uri: photoUrl }}
              style={styles.photo}
              contentFit="cover"
            />
          ) : (
            <Ionicons name="person-outline" size={80} color={colors.icon} />
          )}
        </View>

        {photoUrl ? (
          <View style={styles.buttonColumn}>
            <PressableScale hapticStyle="light" scaleTo={0.97}
              onPress={handleComplete}
              disabled={isSaving}
              style={[styles.primaryButton, { backgroundColor: colors.tint }]}
            >
              <ThemedText style={[styles.primaryButtonText, { color: colors.onAccent }]}>
                {isSaving ? 'Saving...' : 'Complete Profile'}
              </ThemedText>
            </PressableScale>
            <PressableScale hapticStyle="light" scaleTo={0.97}
              onPress={handleTakePhoto}
              disabled={uploading}
              style={[styles.secondaryButton, { borderColor: colors.border }]}
            >
              <ThemedText style={[styles.secondaryButtonText, { color: colors.tint }]}>
                Change Photo
              </ThemedText>
            </PressableScale>
          </View>
        ) : (
          <View style={styles.buttonColumn}>
            <PressableScale hapticStyle="light" scaleTo={0.97}
              onPress={handleTakePhoto}
              disabled={uploading}
              style={[styles.primaryButton, { backgroundColor: colors.tint }]}
            >
              {uploading ? (
                <ActivityIndicator color={colors.onAccent} />
              ) : (
                <>
                  <Ionicons name="camera-outline" size={20} color={colors.onAccent} style={styles.buttonIcon} />
                  <ThemedText style={[styles.primaryButtonText, { color: colors.onAccent }]}>Take Photo</ThemedText>
                </>
              )}
            </PressableScale>
            <PressableScale hapticStyle="light" scaleTo={0.97}
              onPress={handlePickPhoto}
              disabled={uploading}
              style={[styles.secondaryButton, { borderColor: colors.border }]}
            >
              <Ionicons name="images" size={20} color={colors.tint} style={styles.buttonIcon} />
              <ThemedText style={[styles.secondaryButtonText, { color: colors.tint }]}>
                Choose from Gallery
              </ThemedText>
            </PressableScale>
          </View>
        )}
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
    padding: 24,
    alignItems: 'center',
  },
  title: {
    textAlign: 'center',
    marginBottom: 8,
  },
  subtitle: {
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 32,
  },
  photoFrame: {
    width: 220,
    height: 220,
    borderRadius: 110,
    borderWidth: 3,
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 32,
  },
  photo: {
    width: '100%',
    height: '100%',
  },
  buttonColumn: {
    width: '100%',
    gap: 12,
  },
  primaryButton: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 24,
    borderRadius: 12,
  },
  primaryButtonText: {
    fontSize: 16,
    fontWeight: '600',
  },
  secondaryButton: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 24,
    borderRadius: 12,
    borderWidth: 1.5,
  },
  secondaryButtonText: {
    fontSize: 16,
    fontWeight: '600',
  },
  buttonIcon: {
    marginRight: 8,
  },
});
