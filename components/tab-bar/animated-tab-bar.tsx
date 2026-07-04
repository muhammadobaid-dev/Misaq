import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { ThemedText } from '@/components/themed-text';
import { PressableScale } from '@/components/ui/pressable-scale';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

const TAB_BAR_HEIGHT = 52;
const ICON_SIZE = 26;

type IconPair = {
  outline: keyof typeof Ionicons.glyphMap;
  filled: keyof typeof Ionicons.glyphMap;
};

// Maps a route name to its outline/filled Ionicons pair.
// Used by both (tabs) and (wali-tabs) — overlap is fine.
const ROUTE_ICONS: Record<string, IconPair> = {
  index: { outline: 'home-outline', filled: 'home' },
  overview: { outline: 'home-outline', filled: 'home' },
  chats: { outline: 'chatbubbles-outline', filled: 'chatbubbles' },
  profile: { outline: 'person-outline', filled: 'person' },
  settings: { outline: 'settings-outline', filled: 'settings' },
};

function getIconPair(routeName: string): IconPair {
  return ROUTE_ICONS[routeName] ?? { outline: 'ellipse-outline', filled: 'ellipse' };
}

type TabCellProps = {
  routeName: string;
  label: string;
  focused: boolean;
  onPress: () => void;
};

function TabCell({ routeName, label, focused, onPress }: TabCellProps) {
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];
  const progress = useSharedValue(focused ? 1 : 0);

  useEffect(() => {
    progress.value = withTiming(focused ? 1 : 0, {
      duration: 220,
      easing: Easing.out(Easing.cubic),
    });
  }, [focused, progress]);

  const outlineStyle = useAnimatedStyle(() => ({ opacity: 1 - progress.value }));
  const filledStyle = useAnimatedStyle(() => ({ opacity: progress.value }));

  const icons = getIconPair(routeName);

  return (
    <PressableScale
      onPress={onPress}
      hapticStyle="medium"
      scaleTo={0.92}
      style={styles.cell}
    >
      <View style={styles.iconWrap}>
        <Animated.View style={[StyleSheet.absoluteFill, outlineStyle]}>
          <Ionicons name={icons.outline} size={ICON_SIZE} color={colors.tabIconDefault} />
        </Animated.View>
        <Animated.View style={[StyleSheet.absoluteFill, filledStyle]}>
          <Ionicons name={icons.filled} size={ICON_SIZE} color={colors.tabIconSelected} />
        </Animated.View>
      </View>
      <ThemedText
        style={[
          styles.label,
          {
            color: focused ? colors.tabIconSelected : colors.tabIconDefault,
            fontWeight: focused ? '600' : '500',
          },
        ]}
      >
        {label}
      </ThemedText>
    </PressableScale>
  );
}

export function AnimatedTabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];
  const insets = useSafeAreaInsets();

  // Filter to visible routes (e.g., expo-router `href: null` excludes from state.routes,
  // but be defensive in case tabBarItemStyle hides one).
  const visibleRoutes = state.routes.filter((route) => {
    const { options } = descriptors[route.key];
    const itemStyle = options.tabBarItemStyle as { display?: string } | undefined;
    return itemStyle?.display !== 'none';
  });

  return (
    <View
      style={[
        styles.bar,
        {
          height: TAB_BAR_HEIGHT + insets.bottom,
          paddingBottom: insets.bottom,
        },
      ]}
    >
      {/* Solid background — the topBorder hairline below provides separation
          from scrolled content without a frosted-blur "muddy zone". */}
      <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.background }]} />

      {/* Top hairline border */}
      <View style={[styles.topBorder, { backgroundColor: colors.border }]} />

      {/* Row of tab cells */}
      <View style={styles.row}>
        {visibleRoutes.map((route) => {
          const { options } = descriptors[route.key];
          const label =
            typeof options.tabBarLabel === 'string'
              ? options.tabBarLabel
              : (options.title ?? route.name);
          const focused = state.routes[state.index]?.key === route.key;

          const onPress = () => {
            const event = navigation.emit({
              type: 'tabPress',
              target: route.key,
              canPreventDefault: true,
            });
            if (!focused && !event.defaultPrevented) {
              // navigate() generics resolve to `never` in this expo-router setup;
              // cast through a loose signature to call positionally.
              (navigation.navigate as (name: string, params?: object) => void)(
                route.name,
                route.params,
              );
            }
          };

          return (
            <TabCell
              key={route.key}
              routeName={route.name}
              label={label}
              focused={focused}
              onPress={onPress}
            />
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: 'relative',
    overflow: 'hidden',
  },
  topBorder: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: StyleSheet.hairlineWidth,
  },
  row: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
  },
  cell: {
    flex: 1,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  iconWrap: {
    width: ICON_SIZE,
    height: ICON_SIZE,
    position: 'relative',
  },
  label: {
    fontSize: 11,
    letterSpacing: 0.1,
  },
});
