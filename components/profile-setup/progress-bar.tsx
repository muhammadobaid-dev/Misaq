import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, withTiming } from 'react-native-reanimated';

import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useProfileSetup } from '@/contexts/profile-setup';

export function ProgressBar() {
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];
  const { currentStep, totalSteps } = useProfileSetup();
  const displayStep = Math.min(currentStep, totalSteps);

  const animatedStyle = useAnimatedStyle(() => ({
    width: withTiming(`${(displayStep / totalSteps) * 100}%`, { duration: 300 }),
  }));

  return (
    <View style={styles.container}>
      <View style={[styles.track, { backgroundColor: colors.border }]}>
        <Animated.View
          style={[styles.fill, { backgroundColor: colors.tint }, animatedStyle]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 24,
    paddingTop: 8,
    paddingBottom: 8,
  },
  track: {
    height: 5,
    borderRadius: 3,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: 3,
  },
});
