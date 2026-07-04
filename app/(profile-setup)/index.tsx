import { Redirect } from 'expo-router';
import { useProfileSetup } from '@/contexts/profile-setup';

const STEP_SLUGS = ['basic', 'religion', 'appearance', 'personal', 'about', 'intentions', 'preferences', 'wali', 'photo'];

export default function ProfileSetupIndex() {
  const { currentStep, gender, isLoading } = useProfileSetup();

  if (isLoading) return null;

  let safeStep = Math.max(1, Math.min(currentStep, 9));
  // Men skip wali (step 8) — redirect to photo (step 9)
  if (gender === 'male' && safeStep === 8) safeStep = 9;
  const slug = STEP_SLUGS[safeStep - 1];

  return <Redirect href={`/(profile-setup)/step-${safeStep}-${slug}` as any} />;
}
