import React, { useCallback, useRef, useState } from 'react';
import { Dimensions, FlatList, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { ThemedText } from '@/components/themed-text';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

const SCREEN_WIDTH = Dimensions.get('window').width;
const CAROUSEL_PADDING = 16;
const ITEM_WIDTH = SCREEN_WIDTH - CAROUSEL_PADDING * 2;
const ITEM_HEIGHT = ITEM_WIDTH * 1.25; // 4:5 aspect ratio

type PhotoCarouselProps = {
  photoUrls: string[];
};

export function PhotoCarousel({ photoUrls }: PhotoCarouselProps) {
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];
  const [currentIndex, setCurrentIndex] = useState(0);
  const flatListRef = useRef<FlatList>(null);

  const onMomentumScrollEnd = useCallback(
    (event: { nativeEvent: { contentOffset: { x: number } } }) => {
      const index = Math.round(event.nativeEvent.contentOffset.x / ITEM_WIDTH);
      setCurrentIndex(index);
    },
    []
  );

  if (!photoUrls || photoUrls.length === 0) {
    return (
      <View style={[styles.emptyContainer, { borderColor: colors.border }]}>
        <Ionicons name="camera-outline" size={48} color={colors.icon} />
        <ThemedText style={[styles.emptyText, { color: colors.icon }]}>
          No photos yet
        </ThemedText>
      </View>
    );
  }

  return (
    <View>
      <FlatList
        ref={flatListRef}
        data={photoUrls}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={onMomentumScrollEnd}
        keyExtractor={(url) => url}
        renderItem={({ item }) => (
          <View style={[styles.imageContainer, { borderRadius: 12, overflow: 'hidden' }]}>
            <Image
              source={{ uri: item }}
              style={styles.image}
              contentFit="cover"
            />
          </View>
        )}
        getItemLayout={(_, index) => ({
          length: ITEM_WIDTH,
          offset: ITEM_WIDTH * index,
          index,
        })}
      />
      {photoUrls.length > 1 && (
        <View style={styles.dotContainer}>
          {photoUrls.map((_, index) => (
            <View
              key={index}
              style={[
                styles.dot,
                {
                  backgroundColor:
                    index === currentIndex ? colors.tint : colors.border,
                },
              ]}
            />
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  emptyContainer: {
    width: ITEM_WIDTH,
    height: ITEM_HEIGHT * 0.6,
    borderRadius: 12,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    justifyContent: 'center',
    alignItems: 'center',
    alignSelf: 'center',
  },
  emptyText: {
    marginTop: 8,
    fontSize: 14,
  },
  imageContainer: {
    width: ITEM_WIDTH,
    height: ITEM_HEIGHT,
  },
  image: {
    width: '100%',
    height: '100%',
  },
  dotContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
    marginTop: 12,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
});
