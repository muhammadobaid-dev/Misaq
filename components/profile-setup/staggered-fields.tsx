import React from 'react';
import Animated, { FadeInDown } from 'react-native-reanimated';

type StaggeredFieldsProps = {
  children: React.ReactNode;
  /** Per-item delay multiplier (ms). Default 70. */
  step?: number;
  /** Cap delay growth at this index (so very long forms still feel snappy). */
  maxIndex?: number;
};

/**
 * Wraps each non-null child in an Animated.View with a staggered fade-down
 * entrance. Used to make the wizard steps feel alive on mount.
 */
export function StaggeredFields({
  children,
  step = 70,
  maxIndex = 8,
}: StaggeredFieldsProps) {
  let visibleIndex = 0;
  return (
    <>
      {React.Children.map(children, (child) => {
        if (child === null || child === undefined || child === false) return null;
        const delay = Math.min(visibleIndex, maxIndex) * step;
        visibleIndex += 1;
        return (
          <Animated.View
            entering={FadeInDown.delay(delay).springify().damping(20).stiffness(180)}
          >
            {child}
          </Animated.View>
        );
      })}
    </>
  );
}
