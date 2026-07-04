# Lottie animations

The three `.json` files in this directory are **placeholders** — minimal valid
Lottie schemas with `layers: []` so the app compiles and runs but renders
nothing visible at the animation slots. Replace them with real animation files
from [lottiefiles.com](https://lottiefiles.com) at your convenience; no code
changes needed.

## Required files

| File | Used by | Target size | Loop | Suggested search |
| --- | --- | --- | --- | --- |
| `celebration.json` | Mutual match modal + Profile setup completion (full-screen behind content) | screen-sized, `resizeMode="cover"` | `false` — plays once | "confetti celebration burst", "subtle gold confetti", "stripe checkout success" |
| `searching.json` | No-more-matches empty state, Wali no-active-match empty state, Pass-cooldown header | 80 × 80 (empty states), 64 × 64 (cooldown) | `true` — loops continuously | "heart pulse", "radar sweep", "loading dots ring" |
| `empty-chat.json` | Empty conversations list, Wali empty conversations | 80 × 80 | `true` — loops | "chat bubbles floating", "speech bubble bounce" |

## Aesthetic notes

- Pick clean, modern animations — think Apple, Stripe, Phantom Wallet polish.
- Avoid cartoon-style or overly busy animations.
- For `celebration.json`, prefer subtle gold / orange confetti tones to align
  with the brand (`#FF5722` orange, `#FFC107` gold).

## Sourcing workflow

1. Open lottiefiles.com and search the term above.
2. Pick a Lottie. Download the `.json` (not `.lottie` or `.gif`).
3. Drop the file in this directory using the exact filename above.
4. Reload the dev build — the animation slot renders the new file. No
   recompile needed for `.json` swaps.

## Notes

- `lottie-react-native@~7.3.x` is the runtime. Installed via
  `npx expo install lottie-react-native`. Requires the New Architecture
  (Fabric), which this app uses.
- The package adds a native module — **Expo Go cannot render these
  animations**. Test on an EAS dev build, same pattern as ZegoCloud video
  calls.
