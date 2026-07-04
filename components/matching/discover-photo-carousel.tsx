import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

type DiscoverPhotoCarouselProps = {
  photoUrls: string[];
  /** Page width in px (paging snaps to this). */
  width: number;
  /** Vertical offset for the dot row (clear the status bar). */
  topInset?: number;
};

function Dot({
  index,
  scrollX,
  width,
}: {
  index: number;
  scrollX: SharedValue<number>;
  width: number;
}) {
  const style = useAnimatedStyle(() => {
    const input = [(index - 1) * width, index * width, (index + 1) * width];
    return {
      width: interpolate(scrollX.value, input, [7, 22, 7], Extrapolation.CLAMP),
      opacity: interpolate(scrollX.value, input, [0.45, 1, 0.45], Extrapolation.CLAMP),
    };
  });
  return <Animated.View style={[styles.dot, style]} />;
}

export function DiscoverPhotoCarousel({ photoUrls, width, topInset = 12 }: DiscoverPhotoCarouselProps) {
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];
  const scrollX = useSharedValue(0);

  const onScroll = useAnimatedScrollHandler((e) => {
    scrollX.value = e.contentOffset.x;
  });

  const photos = photoUrls ?? [];

  if (photos.length === 0) {
    return (
      <View style={[StyleSheet.absoluteFill, styles.placeholder, { backgroundColor: colors.border }]}>
        <Ionicons name="person" size={96} color={colors.icon} />
      </View>
    );
  }

  return (
    <View style={StyleSheet.absoluteFill}>
      <Animated.ScrollView
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={16}
        style={StyleSheet.absoluteFill}
      >
        {photos.map((uri, i) => (
          <Image
            key={`${uri}-${i}`}
            source={{ uri }}
            style={{ width, height: '100%', backgroundColor: colors.border }}
            contentFit="cover"
            transition={200}
            cachePolicy="memory-disk"
          />
        ))}
      </Animated.ScrollView>

      {photos.length > 1 && (
        <View style={[styles.dots, { top: topInset }]} pointerEvents="none">
          {photos.map((_, i) => (
            <Dot key={i} index={i} scrollX={scrollX} width={width} />
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  placeholder: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  dots: {
    position: 'absolute',
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
  },
  dot: {
    height: 7,
    borderRadius: 4,
    backgroundColor: '#FFFFFF', // intentional: dots sit over photography in both themes
  },
});
