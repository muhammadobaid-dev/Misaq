import { useEffect, useRef } from 'react';
import { AppState, AppStateStatus } from 'react-native';
import * as Location from 'expo-location';
import { supabase } from '@/lib/supabase';

/**
 * Silent GPS re-capture on every app foreground.
 * Updates gps_country/lat/lng + recomputes location_verified/location_flag.
 * Fire-and-forget — never blocks, never shows errors to user.
 */
export function useGpsRefresh(userId: string | null | undefined) {
  const lastCapturedCountry = useRef<string | null>(null);

  useEffect(() => {
    if (!userId) return;

    async function captureGps() {
      try {
        // Silent permission check (no dialog) — if user denied at signup, skip
        const { status } = await Location.getForegroundPermissionsAsync();
        if (status !== 'granted') return;

        const position = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });
        const { latitude, longitude } = position.coords;

        const [geo] = await Location.reverseGeocodeAsync({ latitude, longitude });
        const countryCode = geo?.isoCountryCode ?? null;

        if (!countryCode) return;

        // Skip DB write if country hasn't changed since last capture
        if (countryCode === lastCapturedCountry.current) return;
        lastCapturedCountry.current = countryCode;

        console.log('[GPS Refresh] Country:', countryCode);

        // Fetch current profile for cross-check
        const { data: profile } = await supabase
          .from('profiles')
          .select('country, id_country')
          .eq('id', userId)
          .maybeSingle();

        if (!profile) return;

        const typedCountry = profile.country;
        const idCountry = profile.id_country;

        // Compute location verification state (only when both signals exist)
        let locationFlag: string | null = null;
        let locationVerified = false;

        if (typedCountry && idCountry) {
          const idMatches = idCountry === typedCountry;
          const gpsMatches = countryCode === typedCountry;

          if (idMatches && gpsMatches) {
            locationVerified = true;
            locationFlag = null;
          } else if (idMatches && !gpsMatches) {
            locationFlag = 'partial'; // traveler — ID matches, current GPS doesn't
          } else if (!idMatches && gpsMatches) {
            locationFlag = 'partial'; // GPS matches, ID from elsewhere
          } else {
            locationFlag = 'full'; // both mismatch
          }
        } else if (typedCountry && !idCountry) {
          // Not yet verified — just store GPS, don't overwrite flag fields
          locationFlag = null;
          locationVerified = false;
        }

        // Direct DB write — gps fields are NOT in auth context state, no refreshProfile needed
        await supabase
          .from('profiles')
          .update({
            gps_country: countryCode,
            gps_lat: latitude,
            gps_lng: longitude,
            ...(idCountry ? { location_flag: locationFlag, location_verified: locationVerified } : {}),
          })
          .eq('id', userId);

        console.log('[GPS Refresh] Updated — verified:', locationVerified, 'flag:', locationFlag);
      } catch (err) {
        // Fire-and-forget — never surface errors
        console.log('[GPS Refresh] Failed (non-blocking):', err);
      }
    }

    // Run on mount (app just opened)
    captureGps();

    // Run when app returns to foreground from background
    function handleAppStateChange(nextState: AppStateStatus) {
      if (nextState === 'active') {
        captureGps();
      }
    }

    const subscription = AppState.addEventListener('change', handleAppStateChange);

    return () => {
      subscription.remove();
    };
  }, [userId]);
}
