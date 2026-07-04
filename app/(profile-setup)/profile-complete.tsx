import { useCallback, useEffect, useRef } from 'react';
import { useRouter } from 'expo-router';

import { CompletionCelebration } from '@/components/profile-setup/completion-celebration';
import { useAuth } from '@/contexts/auth';

export default function ProfileCompleteScreen() {
  const router = useRouter();
  const { refreshProfile } = useAuth();
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const goToHome = useCallback(async () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    await refreshProfile();
    router.replace('/(tabs)');
  }, [refreshProfile, router]);

  // Auto-redirect after 3 seconds (matches original behavior).
  useEffect(() => {
    timerRef.current = setTimeout(() => {
      goToHome();
    }, 3000);
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [goToHome]);

  return <CompletionCelebration onGetStarted={goToHome} />;
}
