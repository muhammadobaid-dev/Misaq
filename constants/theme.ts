/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://reactnativeunistyles.vercel.app), etc.
 *
 * Misaq brand palette (locked 2026-05-22). Light is the default theme; dark is a user-toggleable option.
 * Both palettes share the same brand orange `tint` (#FF5722) — orange is the single source of truth.
 * Green (`success`) is reserved for success-state indicators only, NOT branding.
 */

import { Platform } from 'react-native';

const tintColor = '#FF5722';

export const Colors = {
  light: {
    text: '#1A1A1A',
    background: '#FFFFFF',
    tint: tintColor,
    icon: '#6B6B6B',
    tabIconDefault: '#6B6B6B',
    tabIconSelected: tintColor,
    error: '#DC2626',
    border: '#D4D4D4',
    cardBackground: '#FAFAFA',
    amber: '#FFAB40',
    verified: '#FFC107',
    success: '#4CAF50',
    onAccent: '#FFFFFF',
    warning: '#E65100',
    warningSurface: '#FFF3E0',
    warningBorder: '#FFE0B2',
  },
  dark: {
    text: '#FFFFFF',
    background: '#0A0A0A',
    tint: tintColor,
    icon: '#999999',
    tabIconDefault: '#999999',
    tabIconSelected: tintColor,
    error: '#EF4444',
    border: '#2A1F18',
    cardBackground: '#1A1410',
    amber: '#FFAB40',
    verified: '#FFC107',
    success: '#4CAF50',
    onAccent: '#FFFFFF',
    warning: '#FFB74D',
    warningSurface: '#2A1A0A',
    warningBorder: '#4A3520',
  },
};

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
    serif: "Georgia, 'Times New Roman', serif",
    rounded: "'SF Pro Rounded', 'Hiragino Maru Gothic ProN', Meiryo, 'MS PGothic', sans-serif",
    mono: "SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace",
  },
});
