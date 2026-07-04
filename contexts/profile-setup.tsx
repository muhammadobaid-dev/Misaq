import React, { createContext, useContext, useEffect, useState } from 'react';
import { useRouter } from 'expo-router';

import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/auth';
import type { Gender, Profile } from '@/types/profile';
import { getStepRoute } from '@/lib/profile-schemas';

type ProfileSetupContextType = {
  gender: Gender | null;
  setGender: (g: Gender) => void;
  currentStep: number;
  setCurrentStep: (step: number) => void;
  totalSteps: number;
  profileData: Partial<Profile>;
  saveStep: (step: number, data: Record<string, unknown>) => Promise<void>;
  isLoading: boolean;
  isSaving: boolean;
};

const ProfileSetupContext = createContext<ProfileSetupContextType>({
  gender: null,
  setGender: () => {},
  currentStep: 1,
  setCurrentStep: () => {},
  totalSteps: 9,
  profileData: {},
  saveStep: async () => {},
  isLoading: true,
  isSaving: false,
});

export function ProfileSetupProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const router = useRouter();
  const [gender, setGender] = useState<Gender | null>(null);
  const [currentStep, setCurrentStep] = useState(1);
  const [profileData, setProfileData] = useState<Partial<Profile>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  const totalSteps = gender === 'male' ? 8 : 9;

  // Fetch existing profile on mount (for resume)
  useEffect(() => {
    if (!user) return;

    async function fetchProfile() {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', user!.id)
        .single();

      if (data && !error) {
        setProfileData(data);
        setCurrentStep(data.current_step ?? 1);
        if (data.gender) setGender(data.gender as Gender);
      }
      setIsLoading(false);
    }

    fetchProfile();
  }, [user]);

  async function saveStep(step: number, data: Record<string, unknown>) {
    if (!user) return;

    setIsSaving(true);
    const isFinalStep = (gender === 'male' && step === 9) || (gender === 'female' && step === 9);
    const nextStep = (gender === 'male' && step === 7) ? 9 : step + 1;

    const updateData = {
      ...data,
      current_step: isFinalStep ? step : nextStep,
      profile_completed: isFinalStep,
    };

    const { error } = await supabase
      .from('profiles')
      .update(updateData)
      .eq('id', user.id);

    setIsSaving(false);

    if (error) {
      throw new Error(error.message);
    }

    // Update local cache
    setProfileData((prev) => ({ ...prev, ...updateData }));

    if (isFinalStep) {
      // Navigate to profile-complete screen; it will call refreshProfile before going to tabs
      router.replace('/(profile-setup)/profile-complete' as any);
    } else {
      setCurrentStep(nextStep);
      router.replace(getStepRoute(nextStep) as any);
    }
  }

  return (
    <ProfileSetupContext.Provider
      value={{
        gender,
        setGender,
        currentStep,
        setCurrentStep,
        totalSteps,
        profileData,
        saveStep,
        isLoading,
        isSaving,
      }}
    >
      {children}
    </ProfileSetupContext.Provider>
  );
}

export function useProfileSetup() {
  return useContext(ProfileSetupContext);
}
