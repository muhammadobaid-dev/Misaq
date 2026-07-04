import React, { useState } from 'react';
import {
  View,
  Pressable,
  ActivityIndicator,
  Alert,
  ActionSheetIOS,
  Platform,
  Dimensions,
  StyleSheet,
} from 'react-native';
import { Image } from 'expo-image';
import { ThemedText } from '@/components/themed-text';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import {
  pickAndUploadPhoto,
  takeAndUploadPhoto,
  deletePhoto,
  updatePhotoUrls,
} from '@/lib/photo-service';

const MAX_PHOTOS = 6;
const SCREEN_WIDTH = Dimensions.get('window').width;
const GRID_PADDING = 16;
const GRID_GAP = 8;
const SLOT_SIZE = (SCREEN_WIDTH - GRID_PADDING * 2 - GRID_GAP * 2) / 3;

type PhotoGridProps = {
  photoUrls: string[];
  onPhotosChange: (urls: string[]) => void;
  userId: string;
  isVerified: boolean;
};

export function PhotoGrid({ photoUrls, onPhotosChange, userId, isVerified }: PhotoGridProps) {
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme ?? 'light'];
  const [uploadingSlot, setUploadingSlot] = useState<number | null>(null);

  const uploadPhoto = async (slotIndex: number, source: 'gallery' | 'camera') => {
    try {
      setUploadingSlot(slotIndex);
      const url =
        source === 'camera'
          ? await takeAndUploadPhoto(userId)
          : await pickAndUploadPhoto(userId);
      if (!url) return;

      const newUrls = [...photoUrls, url];
      await updatePhotoUrls(userId, newUrls);
      onPhotosChange(newUrls);
    } catch (error: any) {
      Alert.alert('Upload Failed', error.message);
    } finally {
      setUploadingSlot(null);
    }
  };

  const handleAddPhoto = (slotIndex: number) => {
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          options: ['Take Photo', 'Choose from Gallery', 'Cancel'],
          cancelButtonIndex: 2,
        },
        (buttonIndex) => {
          if (buttonIndex === 0) uploadPhoto(slotIndex, 'camera');
          else if (buttonIndex === 1) uploadPhoto(slotIndex, 'gallery');
        }
      );
    } else {
      Alert.alert('Add Photo', 'Choose a source', [
        { text: 'Take Photo', onPress: () => uploadPhoto(slotIndex, 'camera') },
        { text: 'Choose from Gallery', onPress: () => uploadPhoto(slotIndex, 'gallery') },
        { text: 'Cancel', style: 'cancel' },
      ]);
    }
  };

  const handleDeletePhoto = (slotIndex: number) => {
    const url = photoUrls[slotIndex];
    Alert.alert('Delete Photo', 'Are you sure you want to delete this photo?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await deletePhoto(url);
            const newUrls = photoUrls.filter((_, i) => i !== slotIndex);
            await updatePhotoUrls(userId, newUrls);
            onPhotosChange(newUrls);
          } catch (error: any) {
            Alert.alert('Error', error.message);
          }
        },
      },
    ]);
  };

  const slots = Array.from({ length: MAX_PHOTOS }, (_, i) => i);

  return (
    <View>
      <View style={styles.grid}>
        {slots.map((slotIndex) => {
        const hasPhoto = slotIndex < photoUrls.length;
        const isUploading = uploadingSlot === slotIndex;

        return (
          <View key={slotIndex} style={styles.slotWrapper}>
            {hasPhoto ? (
              <View style={[styles.slot, { borderColor: colors.border }]}>
                <Image
                  source={{ uri: photoUrls[slotIndex] }}
                  style={styles.photo}
                  contentFit="cover"
                />
                {isVerified && (
                  <Pressable
                    style={[styles.deleteButton, { backgroundColor: colors.error }]}
                    onPress={() => handleDeletePhoto(slotIndex)}
                  >
                    <ThemedText style={[styles.deleteButtonText, { color: colors.onAccent }]}>✕</ThemedText>
                  </Pressable>
                )}
                {slotIndex === 0 && (
                  <View style={[styles.mainLabel, { backgroundColor: colors.tint }]}>
                    <ThemedText style={[styles.mainLabelText, { color: colors.onAccent }]}>Main Photo</ThemedText>
                  </View>
                )}
              </View>
            ) : isVerified ? (
              <Pressable
                style={[
                  styles.slot,
                  styles.emptySlot,
                  { borderColor: colors.border },
                ]}
                onPress={() => handleAddPhoto(slotIndex)}
                disabled={isUploading || slotIndex > photoUrls.length}
              >
                {isUploading ? (
                  <ActivityIndicator size="small" color={colors.tint} />
                ) : (
                  <>
                    <ThemedText style={[styles.addIcon, { color: colors.icon }]}>+</ThemedText>
                    {slotIndex === 0 && (
                      <ThemedText style={[styles.slotLabel, { color: colors.icon }]}>
                        Main Photo
                      </ThemedText>
                    )}
                  </>
                )}
              </Pressable>
            ) : (
              <View
                style={[
                  styles.slot,
                  styles.emptySlot,
                  { borderColor: colors.border, opacity: 0.3 },
                ]}
              />
            )}
          </View>
        );
      })}
      </View>
      {!isVerified && (
        <ThemedText style={[styles.verifyHint, { color: colors.icon }]}>
          Verify your identity to add or remove photos.
        </ThemedText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: GRID_GAP,
  },
  slotWrapper: {
    width: SLOT_SIZE,
    height: SLOT_SIZE,
  },
  slot: {
    width: '100%',
    height: '100%',
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 1,
  },
  emptySlot: {
    borderStyle: 'dashed',
    borderWidth: 1.5,
    justifyContent: 'center',
    alignItems: 'center',
  },
  photo: {
    width: '100%',
    height: '100%',
  },
  addIcon: {
    fontSize: 32,
    fontWeight: '300',
  },
  slotLabel: {
    fontSize: 11,
    marginTop: 4,
  },
  deleteButton: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 24,
    height: 24,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  deleteButtonText: {
    fontSize: 12,
    fontWeight: '700',
    lineHeight: 14,
  },
  mainLabel: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingVertical: 3,
    alignItems: 'center',
  },
  mainLabelText: {
    fontSize: 10,
    fontWeight: '600',
  },
  verifyHint: {
    textAlign: 'center',
    marginTop: 12,
    fontSize: 13,
  },
});
