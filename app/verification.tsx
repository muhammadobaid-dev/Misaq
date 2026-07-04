import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useAuth } from '@/contexts/auth';
import { getVerificationSource, clearVerificationSource } from '@/lib/navigation-state';
import {
  captureSelfie,
  pickOrCaptureIdDocument,
  uploadSelfie,
  uploadIdDocument,
  startVerification,
} from '@/lib/verification-service';
import type { VerificationStatus } from '@/types/profile';

type Step = 'selfie' | 'liveness' | 'id-document' | 'processing' | 'result';

export default function VerificationScreen() {
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];
  const router = useRouter();
  const { user, refreshProfile, forceSignOut, currentRole } = useAuth();
  const isWaliMode = currentRole === 'wali';

  const [step, setStep] = useState<Step>('selfie');
  const [selfieUri, setSelfieUri] = useState<string | null>(null);
  const [idUri, setIdUri] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [resultStatus, setResultStatus] = useState<VerificationStatus | null>(null);
  const [rejectionReasons, setRejectionReasons] = useState<string[]>([]);

  // -- Selfie step --

  const handleTakeSelfie = async () => {
    try {
      setLoading(true);
      const uri = await captureSelfie();
      if (uri) setSelfieUri(uri);
    } catch (err: any) {
      Alert.alert('Error', err.message);
    } finally {
      setLoading(false);
    }
  };

  // -- Liveness step (AWS Face Liveness WebView) --

  const handleLivenessMessage = (event: WebViewMessageEvent) => {
    try {
      const data = JSON.parse(event.nativeEvent.data);
      if (data.type === 'LIVENESS_COMPLETE') {
        if (typeof data.confidence === 'number' && data.confidence >= 90) {
          console.log('[Verification] Liveness passed, confidence:', data.confidence);
          setStep('id-document');
        } else {
          console.log('[Verification] Liveness failed, confidence:', data.confidence);
          Alert.alert(
            'Liveness Check Failed',
            'Please try again with better lighting and your face clearly visible.'
          );
          setStep('selfie');
        }
      } else if (data.type === 'LIVENESS_ERROR') {
        console.log('[Verification] Liveness error:', data.error);
        Alert.alert('Verification Error', 'Something went wrong. Please try again.');
        setStep('selfie');
      }
    } catch (err) {
      console.error('[Verification] WebView message parse error:', err);
    }
  };

  const handleWebViewLoadError = () => {
    Alert.alert(
      'Connection Error',
      "Couldn't reach the verification service. Check your internet connection and try again."
    );
    setStep('selfie');
  };

  // -- ID step --

  const handleIdFromCamera = async () => {
    try {
      setLoading(true);
      const uri = await pickOrCaptureIdDocument('camera');
      if (uri) setIdUri(uri);
    } catch (err: any) {
      Alert.alert('Error', err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleIdFromGallery = async () => {
    try {
      setLoading(true);
      const uri = await pickOrCaptureIdDocument('gallery');
      if (uri) setIdUri(uri);
    } catch (err: any) {
      Alert.alert('Error', err.message);
    } finally {
      setLoading(false);
    }
  };

  // -- Submit --

  const handleSubmit = async () => {
    if (!user || !idUri || !selfieUri) return;

    setStep('processing');
    try {
      await Promise.all([
        uploadSelfie(user.id, selfieUri),
        uploadIdDocument(user.id, idUri),
      ]);
      const result = isWaliMode
        ? await startVerification(user.id, { isWali: true })
        : await startVerification(user.id);

      setResultStatus(result.status);
      setRejectionReasons(result.reasons ?? []);
      setStep('result');
    } catch (err: any) {
      Alert.alert('Verification Error', err.message);
      setStep('id-document');
    }
  };

  // -- Result actions --

  const handleContinue = async () => {
    const source = await getVerificationSource();
    console.log('[Verification] handleContinue source:', source, 'isWaliMode:', isWaliMode);
    if (source === 'edit-profile') {
      await clearVerificationSource();
      // RE-VERIFICATION: dismiss modal FIRST while Stack is stable
      // (do NOT call refreshProfile before dismissing — it reads last_active_role
      // from DB which can set currentRole='wali' for dual-role users, swapping
      // the root layout Stack and unmounting this modal before dismiss fires)
      console.log('[Verification] edit-profile branch hit, canDismiss:', router.canDismiss());
      if (router.canDismiss()) {
        router.dismiss();
      } else {
        router.back();
      }
      // Refresh profile AFTER modal is dismissed so the profile tab picks up
      // the updated verification_status and selfie_url from the edge function
      setTimeout(() => {
        refreshProfile();
      }, 300);
    } else if (isWaliMode) {
      console.log('[Verification] Wali success - refreshing profile before navigating');
      await refreshProfile();
      // Small delay to let React flush state and re-render the root layout Stack
      setTimeout(() => {
        router.replace('/(wali-tabs)/' as any);
      }, 200);
    } else {
      // INITIAL VERIFICATION / HOME TAB VERIFY NOW: dismiss first, refresh after
      // (refreshProfile reads last_active_role which can swap Stack for dual-role users)
      if (router.canDismiss()) {
        router.dismiss();
      } else {
        router.back();
      }
      setTimeout(() => {
        refreshProfile();
      }, 300);
    }
  };

  const handleRetry = () => {
    // Check if the issue was only about the ID document (not selfie-related)
    const hasIdIssueOnly = rejectionReasons.length > 0 &&
      rejectionReasons.every(r =>
        r.toLowerCase().includes('id') ||
        r.toLowerCase().includes('document') ||
        r.toLowerCase().includes('name') ||
        r.toLowerCase().includes('date of birth')
      );

    if (hasIdIssueOnly) {
      // Go back to ID step, keep selfie
      setIdUri(null);
      setResultStatus(null);
      setRejectionReasons([]);
      setStep('id-document');
      return;
    }
    // Otherwise reset everything
    setSelfieUri(null);
    setIdUri(null);
    setResultStatus(null);
    setRejectionReasons([]);
    setStep('selfie');
  };

  const handleUpdateProfile = () => {
    if (isWaliMode) {
      router.replace('/wali-onboarding?editMode=true' as any);
    } else {
      router.replace('/(tabs)/profile');
    }
  };

  // -- Close --

  const handleClose = () => {
    if (step === 'processing') return; // Don't allow closing during processing
    if (isWaliMode) {
      router.replace('/wali-onboarding?editMode=true' as any);
    } else {
      router.back();
    }
  };

  const handleSignOutPress = () => {
    Alert.alert(
      'Sign Out',
      'Are you sure you want to sign out?',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Sign Out', style: 'destructive', onPress: () => forceSignOut() },
      ]
    );
  };

  // -- Renders --

  const renderSelfieStep = () => (
    <ScrollView contentContainerStyle={styles.stepContent}>
      <ThemedText type="title" style={styles.stepTitle}>
        Take a Selfie
      </ThemedText>
      <ThemedText style={[styles.stepDescription, { color: colors.icon }]}>
        {"We'll compare this with your profile photo to verify your identity."}
      </ThemedText>

      <View style={[styles.selfieFrame, { borderColor: colors.tint }]}>
        {selfieUri ? (
          <Image source={{ uri: selfieUri }} style={styles.selfieImage} />
        ) : (
          <Ionicons name="person-outline" size={80} color={colors.icon} />
        )}
      </View>

      {selfieUri ? (
        <View style={styles.buttonRow}>
          <Pressable
            onPress={() => setSelfieUri(null)}
            style={[styles.secondaryButton, { borderColor: colors.border }]}
          >
            <ThemedText style={styles.secondaryButtonText}>Retake</ThemedText>
          </Pressable>
          <Pressable
            onPress={() => setStep('liveness')}
            style={[styles.primaryButton, { backgroundColor: colors.tint }]}
          >
            <ThemedText style={[styles.primaryButtonText, { color: colors.onAccent }]}>Next</ThemedText>
          </Pressable>
        </View>
      ) : (
        <View style={styles.buttonColumn}>
          <Pressable
            onPress={handleTakeSelfie}
            disabled={loading}
            style={[styles.primaryButton, { backgroundColor: colors.tint }]}
          >
            {loading ? (
              <ActivityIndicator color={colors.onAccent} />
            ) : (
              <>
                <Ionicons name="camera-outline" size={20} color={colors.onAccent} style={styles.buttonIcon} />
                <ThemedText style={[styles.primaryButtonText, { color: colors.onAccent }]}>Take Selfie</ThemedText>
              </>
            )}
          </Pressable>
        </View>
      )}
    </ScrollView>
  );

  const renderLivenessStep = () => (
    <View style={{ flex: 1 }}>
      <WebView
        source={{ uri: 'https://misaq.app/liveness/' }}
        style={{ flex: 1 }}
        javaScriptEnabled
        mediaPlaybackRequiresUserAction={false}
        allowsInlineMediaPlayback
        mediaCapturePermissionGrantType="grant"
        onMessage={handleLivenessMessage}
        onError={handleWebViewLoadError}
      />
    </View>
  );

  const renderIdStep = () => (
    <ScrollView contentContainerStyle={styles.stepContent}>
      <ThemedText type="title" style={styles.stepTitle}>
        Upload Your ID
      </ThemedText>
      <ThemedText style={[styles.stepDescription, { color: colors.icon }]}>
        {"Government-issued ID showing your name and date of birth (passport, national ID, or driver's license)."}
      </ThemedText>

      {idUri ? (
        <>
          <View style={[styles.idPreview, { borderColor: colors.border }]}>
            <Image source={{ uri: idUri }} style={styles.idImage} resizeMode="contain" />
          </View>
          <View style={styles.buttonRow}>
            <Pressable
              onPress={() => setIdUri(null)}
              style={[styles.secondaryButton, { borderColor: colors.border }]}
            >
              <ThemedText style={styles.secondaryButtonText}>Reselect</ThemedText>
            </Pressable>
            <Pressable
              onPress={handleSubmit}
              style={[styles.primaryButton, { backgroundColor: colors.tint }]}
            >
              <ThemedText style={[styles.primaryButtonText, { color: colors.onAccent }]}>Submit</ThemedText>
            </Pressable>
          </View>
        </>
      ) : (
        <View style={styles.buttonColumn}>
          <Pressable
            onPress={handleIdFromCamera}
            disabled={loading}
            style={[styles.primaryButton, { backgroundColor: colors.tint }]}
          >
            {loading ? (
              <ActivityIndicator color={colors.onAccent} />
            ) : (
              <>
                <Ionicons name="camera-outline" size={20} color={colors.onAccent} style={styles.buttonIcon} />
                <ThemedText style={[styles.primaryButtonText, { color: colors.onAccent }]}>Take Photo</ThemedText>
              </>
            )}
          </Pressable>
          <Pressable
            onPress={handleIdFromGallery}
            disabled={loading}
            style={[styles.secondaryButton, { borderColor: colors.border }]}
          >
            <Ionicons name="images" size={20} color={colors.tint} style={styles.buttonIcon} />
            <ThemedText style={[styles.secondaryButtonText, { color: colors.tint }]}>
              Choose from Gallery
            </ThemedText>
          </Pressable>
        </View>
      )}

      {isWaliMode && (
        <Pressable
          onPress={() => router.replace('/wali-onboarding?editMode=true' as any)}
          style={styles.editProfileLink}
        >
          <ThemedText style={[styles.editProfileLinkText, { color: colors.icon }]}>
            {"Need to edit your details? "}
            <ThemedText style={{ color: colors.tint, fontWeight: '600' }}>Edit Profile</ThemedText>
          </ThemedText>
        </Pressable>
      )}
    </ScrollView>
  );

  const renderProcessing = () => (
    <View style={styles.centeredContent}>
      <ActivityIndicator size="large" color={colors.tint} />
      <ThemedText type="subtitle" style={styles.processingTitle}>
        Verifying your identity...
      </ThemedText>
      <ThemedText style={[styles.processingSubtitle, { color: colors.icon }]}>
        This may take up to 30 seconds.
      </ThemedText>
    </View>
  );

  const renderResult = () => {
    if (resultStatus === 'verified') {
      return (
        <View style={styles.centeredContent}>
          <Ionicons name="checkmark-circle" size={80} color={colors.success} />
          <ThemedText type="title" style={styles.resultTitle}>
            Identity Verified!
          </ThemedText>
          <ThemedText style={[styles.resultDescription, { color: colors.icon }]}>
            Your identity has been confirmed. You can now start seeing matches.
          </ThemedText>
          <Pressable
            onPress={handleContinue}
            style={[styles.resultButton, { backgroundColor: colors.success, marginTop: 32 }]}
          >
            <ThemedText style={[styles.primaryButtonText, { color: colors.onAccent }]}>Continue</ThemedText>
          </Pressable>
        </View>
      );
    }

    if (resultStatus === 'rejected') {
      // Show Update Profile for all wali rejections (any identity mismatch may need profile edits)
      const showUpdateProfile = isWaliMode || rejectionReasons.some(r => r.toLowerCase().includes('date of birth'));
      return (
        <ScrollView contentContainerStyle={styles.centeredContent}>
          <Ionicons name="close-circle" size={80} color={colors.error} />
          <ThemedText type="title" style={styles.resultTitle}>
            Verification Failed
          </ThemedText>
          {rejectionReasons.length > 1 ? (
            <View style={styles.reasonsList}>
              <ThemedText style={[styles.resultDescription, { color: colors.icon }]}>
                Verification failed for the following reasons:
              </ThemedText>
              {rejectionReasons.map((reason, index) => (
                <ThemedText
                  key={index}
                  style={[styles.reasonItem, { color: colors.icon }]}
                >
                  {`${index + 1}. ${reason}`}
                </ThemedText>
              ))}
            </View>
          ) : rejectionReasons.length === 1 ? (
            <ThemedText style={[styles.resultDescription, { color: colors.icon }]}>
              {rejectionReasons[0]}
            </ThemedText>
          ) : (
            <ThemedText style={[styles.resultDescription, { color: colors.icon }]}>
              Make sure your selfie clearly shows your face and matches your profile photo.
            </ThemedText>
          )}
          <Pressable
            onPress={handleRetry}
            style={[styles.resultButton, { backgroundColor: colors.tint, marginTop: 32 }]}
          >
            <ThemedText style={[styles.primaryButtonText, { color: colors.onAccent }]}>Try Again</ThemedText>
          </Pressable>
          {showUpdateProfile && (
            <Pressable
              onPress={handleUpdateProfile}
              style={[styles.resultButton, { backgroundColor: colors.error, marginTop: 12 }]}
            >
              <ThemedText style={[styles.primaryButtonText, { color: colors.onAccent }]}>Update Profile</ThemedText>
            </Pressable>
          )}
        </ScrollView>
      );
    }

    // pending_review
    return (
      <View style={styles.centeredContent}>
        <Ionicons name="time" size={80} color={colors.amber} />
        <ThemedText type="title" style={styles.resultTitle}>
          Under Review
        </ThemedText>
        <ThemedText style={[styles.resultDescription, { color: colors.icon }]}>
          {"Your verification is being reviewed. You'll be notified once it's complete, InshAllah."}
        </ThemedText>
        <Pressable
          onPress={handleContinue}
          style={[styles.resultButton, { backgroundColor: colors.tint, marginTop: 32 }]}
        >
          <ThemedText style={[styles.primaryButtonText, { color: colors.onAccent }]}>Go Back</ThemedText>
        </Pressable>
      </View>
    );
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
      <ThemedView style={styles.container}>
        {/* Header with close button */}
        {step !== 'processing' && (
          <View style={styles.header}>
            <Pressable onPress={handleClose} hitSlop={12}>
              <Ionicons name={isWaliMode ? "arrow-back" : "close"} size={28} color={colors.text} />
            </Pressable>
            {(step === 'selfie' || step === 'liveness' || step === 'id-document') && (
              <View style={styles.stepIndicator}>
                <View
                  style={[
                    styles.stepDot,
                    { backgroundColor: colors.tint },
                  ]}
                />
                <View
                  style={[
                    styles.stepDot,
                    {
                      backgroundColor:
                        step !== 'selfie' ? colors.tint : colors.border,
                    },
                  ]}
                />
                <View
                  style={[
                    styles.stepDot,
                    {
                      backgroundColor:
                        step === 'id-document' ? colors.tint : colors.border,
                    },
                  ]}
                />
              </View>
            )}
            <View style={{ width: 28 }} />
          </View>
        )}

        {/* Step content */}
        {step === 'selfie' && renderSelfieStep()}
        {step === 'liveness' && renderLivenessStep()}
        {step === 'id-document' && renderIdStep()}
        {step === 'processing' && renderProcessing()}
        {step === 'result' && renderResult()}

        {isWaliMode && (
          <Pressable onPress={handleSignOutPress} style={styles.waliSignOutLink}>
            <ThemedText style={[styles.waliSignOutText, { color: colors.error }]}>Sign Out</ThemedText>
          </Pressable>
        )}
      </ThemedView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  stepIndicator: {
    flexDirection: 'row',
    gap: 8,
  },
  stepDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  stepContent: {
    flexGrow: 1,
    padding: 24,
    alignItems: 'center',
  },
  centeredContent: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  stepTitle: {
    textAlign: 'center',
    marginBottom: 8,
  },
  stepDescription: {
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 32,
  },
  selfieFrame: {
    width: 220,
    height: 220,
    borderRadius: 110,
    borderWidth: 3,
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 32,
  },
  selfieImage: {
    width: '100%',
    height: '100%',
  },
  idPreview: {
    width: '100%',
    height: 220,
    borderRadius: 12,
    borderWidth: 2,
    overflow: 'hidden',
    marginBottom: 24,
  },
  idImage: {
    width: '100%',
    height: '100%',
  },
  buttonColumn: {
    width: '100%',
    gap: 12,
  },
  buttonRow: {
    flexDirection: 'row',
    gap: 12,
    width: '100%',
  },
  primaryButton: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 24,
    borderRadius: 12,
  },
  primaryButtonText: {
    fontSize: 16,
    fontWeight: '600',
  },
  secondaryButton: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 24,
    borderRadius: 12,
    borderWidth: 1.5,
  },
  secondaryButtonText: {
    fontSize: 16,
    fontWeight: '600',
  },
  buttonIcon: {
    marginRight: 8,
  },
  processingTitle: {
    marginTop: 24,
    textAlign: 'center',
  },
  processingSubtitle: {
    marginTop: 8,
    textAlign: 'center',
  },
  resultTitle: {
    marginTop: 16,
    textAlign: 'center',
  },
  resultDescription: {
    marginTop: 12,
    textAlign: 'center',
    lineHeight: 22,
    paddingHorizontal: 16,
  },
  reasonsList: {
    marginTop: 12,
    paddingHorizontal: 16,
    width: '100%',
  },
  reasonItem: {
    marginTop: 8,
    lineHeight: 22,
    paddingHorizontal: 16,
    textAlign: 'left',
  },
  resultHint: {
    marginTop: 16,
    textAlign: 'center',
    fontSize: 14,
    lineHeight: 20,
    paddingHorizontal: 16,
  },
  resultButton: {
    height: 50,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 32,
    paddingVertical: 14,
    borderRadius: 12,
    alignSelf: 'center',
    minWidth: 200,
  },
  editProfileLink: {
    marginTop: 24,
    alignItems: 'center',
  },
  editProfileLinkText: {
    fontSize: 14,
    textAlign: 'center',
  },
  waliSignOutLink: {
    marginTop: 32,
    marginBottom: 16,
    alignItems: 'center',
    paddingVertical: 12,
  },
  waliSignOutText: {
    fontSize: 16,
    fontWeight: '500',
  },
});
