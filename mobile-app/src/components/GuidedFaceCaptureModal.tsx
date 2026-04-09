import { useCameraPermissions } from 'expo-camera';
import { Camera, CameraType, FaceDetectionResult } from 'expo-camera/legacy';
import * as FaceDetector from 'expo-face-detector';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { FACE_POSES } from '../constants/faceCapture';
import { FaceCapture } from '../types/faceCapture';
import {
  ValidationMetrics,
  buildLiveMetrics,
  inferHeadDirection,
  validateFaceForPose,
  validateMetricsForPose,
} from '../utils/faceValidation';

type GuidedFaceCaptureModalProps = {
  visible: boolean;
  captures: Array<FaceCapture | null>;
  onClose: () => void;
  onCaptureSaved: (capture: FaceCapture) => void;
  onSequenceCompleted: () => void;
};

function getNextIncompleteIndex(captures: Array<FaceCapture | null>): number {
  const nextIndex = captures.findIndex((capture) => capture === null);
  return nextIndex === -1 ? FACE_POSES.length - 1 : nextIndex;
}

export function GuidedFaceCaptureModal({
  visible,
  captures,
  onClose,
  onCaptureSaved,
  onSequenceCompleted,
}: GuidedFaceCaptureModalProps) {
  const [permission, requestPermission] = useCameraPermissions();
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [liveMetrics, setLiveMetrics] = useState<ValidationMetrics | null>(null);
  const [cameraSize, setCameraSize] = useState({ width: 0, height: 0 });
  const [isDetectionEnabled, setIsDetectionEnabled] = useState(true);
  const [currentPoseIndex, setCurrentPoseIndex] = useState(0);
  const [previewUri, setPreviewUri] = useState<string | null>(null);
  const [previewAccepted, setPreviewAccepted] = useState(false);
  const cameraRef = useRef<Camera | null>(null);
  const currentPoseIndexRef = useRef(0);
  const isAnalyzingRef = useRef(false);
  const pendingCaptureRef = useRef<FaceCapture | null>(null);

  const currentPose = FACE_POSES[currentPoseIndex];
  const capturedCount = captures.filter(Boolean).length;

  useEffect(() => {
    currentPoseIndexRef.current = currentPoseIndex;
  }, [currentPoseIndex]);

  useEffect(() => {
    isAnalyzingRef.current = isAnalyzing;
  }, [isAnalyzing]);

  useEffect(() => {
    if (!visible) {
      return;
    }

    const nextIndex = getNextIncompleteIndex(captures);
    setCurrentPoseIndex(nextIndex);
    setIsAnalyzing(false);
    setLiveMetrics(null);
    setIsDetectionEnabled(true);
    setPreviewUri(null);
    setPreviewAccepted(false);
    pendingCaptureRef.current = null;

    const nextPose = FACE_POSES[nextIndex];
    if (nextPose) {
      setFeedback(`Anza na ${nextPose.instruction}`);
    } else {
      setFeedback(null);
    }
  }, [visible]);

  useEffect(() => {
    setLiveMetrics(null);
    setPreviewUri(null);
    setPreviewAccepted(false);
    pendingCaptureRef.current = null;

    if (visible && currentPose) {
      setFeedback(`Sasa ${currentPose.instruction}`);
    }
  }, [currentPoseIndex, visible]);

  async function handleTakePicture() {
    const poseIndex = currentPoseIndexRef.current;
    const poseConfig = FACE_POSES[poseIndex];

    if (!cameraRef.current || !poseConfig || isAnalyzingRef.current) {
      return;
    }

    try {
      setIsAnalyzing(true);
      setIsDetectionEnabled(false);
      setFeedback(`Inachambua picha ya ${poseConfig.shortLabel}...`);

      await new Promise((resolve) => setTimeout(resolve, 120));

      const picture = await cameraRef.current.takePictureAsync({
        quality: 0.85,
        skipProcessing: false,
      });

      if (!picture?.uri) {
        setFeedback('Imeshindikana kupata picha. Jaribu tena.');
        setIsDetectionEnabled(true);
        return;
      }

      const result = await FaceDetector.detectFacesAsync(picture.uri, {
        mode: FaceDetector.FaceDetectorMode.accurate,
        detectLandmarks: FaceDetector.FaceDetectorLandmarks.all,
        runClassifications: FaceDetector.FaceDetectorClassifications.all,
      });
      const validation = validateFaceForPose(result, poseConfig.id);
      setPreviewUri(picture.uri);

      if (!validation.ok) {
        setPreviewAccepted(false);
        pendingCaptureRef.current = {
          pose: poseConfig.id,
          uri: picture.uri,
        };
        setFeedback(
          `${validation.message} Ukiridhika na preview, unaweza bado kubonyeza "Hifadhi picha hii", au "Rudia" kupiga nyingine.`,
        );
        return;
      }

      pendingCaptureRef.current = {
        pose: poseConfig.id,
        uri: picture.uri,
      };
      setPreviewAccepted(true);
      setFeedback(
        'Picha imekubaliwa. Ukiridhika na preview bonyeza "Hifadhi picha hii", usiporidhika bonyeza "Rudia".',
      );
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Tatizo limetokea wakati wa kupiga picha.';

      if (message.includes('expo-face-detector')) {
        setFeedback(
          'Face detection haipatikani kwenye Expo Go. Tumia development build kwa `npx expo run:android` au `npx expo run:ios`.',
        );
      } else {
        setFeedback(message);
      }

      setPreviewAccepted(false);
      setPreviewUri(null);
      pendingCaptureRef.current = null;
      setIsDetectionEnabled(true);
    } finally {
      setIsAnalyzing(false);
    }
  }

  function handleRetake() {
    setPreviewUri(null);
    setPreviewAccepted(false);
    pendingCaptureRef.current = null;
    setIsDetectionEnabled(true);
    setFeedback(currentPose ? `Sasa ${currentPose.instruction}` : null);
  }

  function handleUsePhoto() {
    const poseIndex = currentPoseIndexRef.current;
    const nextIndex = poseIndex + 1;
    const pendingCapture = pendingCaptureRef.current;

    if (!pendingCapture) {
      return;
    }

    onCaptureSaved(pendingCapture);
    setPreviewUri(null);
    setPreviewAccepted(false);
    pendingCaptureRef.current = null;

    if (nextIndex >= FACE_POSES.length) {
      setFeedback('Picha zote zimekamilika na zimehifadhiwa.');
      onSequenceCompleted();
      return;
    }

    const nextPose = FACE_POSES[nextIndex];
    setCurrentPoseIndex(nextIndex);
    setIsDetectionEnabled(true);
    setFeedback(`Imehifadhiwa. Sasa ${nextPose.instruction}`);
  }

  async function handleRequestPermission() {
    const result = await requestPermission();

    if (!result.granted) {
      setFeedback('Ruhusa ya camera inahitajika ili kuendelea.');
    }
  }

  function handleFacesDetected(event: FaceDetectionResult) {
    if (!currentPose || !isDetectionEnabled) {
      return;
    }

    const firstFace = (event.faces?.[0] as FaceDetector.FaceFeature | undefined) ?? null;
    const nextMetrics = buildLiveMetrics(
      firstFace,
      event.faces?.length ?? 0,
      cameraSize.width,
      cameraSize.height,
    );
    setLiveMetrics(nextMetrics);
    const validation = validateMetricsForPose(nextMetrics, currentPose.id);
    setFeedback(
      validation.ok
        ? `Pose iko sawa. Bonyeza "Piga picha" kuendelea na ${currentPose.shortLabel}.`
        : validation.message,
    );
  }

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen">
      <View style={styles.container}>
        <View style={styles.topBar}>
          <Pressable onPress={onClose} style={styles.secondaryButton}>
            <Text style={styles.secondaryButtonText}>Funga</Text>
          </Pressable>
          <View style={styles.topBarCopy}>
            <Text style={styles.title}>Camera ya mwanafunzi</Text>
            <Text style={styles.subtitle}>
              Picha {Math.min(currentPoseIndex + 1, FACE_POSES.length)} ya {FACE_POSES.length}
            </Text>
          </View>
        </View>

        {!permission?.granted ? (
          <View style={styles.permissionCard}>
            <Text style={styles.permissionTitle}>Camera permission inahitajika</Text>
            <Text style={styles.permissionText}>
              Ruhusu camera ili app ichukue picha zote mfululizo ndani ya box moja.
            </Text>
            <Pressable onPress={handleRequestPermission} style={styles.primaryButton}>
              <Text style={styles.primaryButtonText}>Ruhusu camera</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.cameraShell}>
            {previewUri ? (
              <View style={styles.previewShell}>
                <Image source={{ uri: previewUri }} style={styles.previewImage} />
              </View>
            ) : (
              <>
                <Camera
                  ref={cameraRef}
                  style={styles.camera}
                  type={CameraType.back}
                  ratio="4:3"
                  onFacesDetected={isDetectionEnabled ? handleFacesDetected : undefined}
                  faceDetectorSettings={
                    isDetectionEnabled
                      ? {
                          mode: FaceDetector.FaceDetectorMode.fast,
                          detectLandmarks: FaceDetector.FaceDetectorLandmarks.all,
                          runClassifications: FaceDetector.FaceDetectorClassifications.all,
                          tracking: true,
                          minDetectionInterval: 180,
                        }
                      : undefined
                  }
                  onLayout={(event) => {
                    const { width, height } = event.nativeEvent.layout;
                    setCameraSize({ width, height });
                  }}
                />
                <View pointerEvents="none" style={styles.overlay}>
                  <View style={styles.frameGuide}>
                    <View style={[styles.corner, styles.topLeft]} />
                    <View style={[styles.corner, styles.topRight]} />
                    <View style={[styles.corner, styles.bottomLeft]} />
                    <View style={[styles.corner, styles.bottomRight]} />
                  </View>

                  <View style={styles.guideCard}>
                    <Text style={styles.progressText}>
                      Imepatikana {capturedCount}/{FACE_POSES.length}
                    </Text>
                    <Text style={styles.guideTitle}>{currentPose?.title}</Text>
                    <Text style={styles.guideText}>{currentPose?.instruction}</Text>
                    <Text style={styles.guideNote}>{currentPose?.hint}</Text>
                    <View style={styles.directionBadge}>
                      <Text style={styles.directionBadgeLabel}>Direction ya sasa</Text>
                      <Text style={styles.directionBadgeValue}>
                        {inferHeadDirection(liveMetrics)}
                      </Text>
                    </View>
                  </View>
                </View>
              </>
            )}
          </View>
        )}

        <View style={styles.bottomArea}>
          <Text style={styles.feedback}>
            {feedback ??
              'Weka uso ndani ya box, halafu bonyeza Piga picha. App itachambua picha baada ya kupiga.'}
          </Text>
          {previewUri ? (
            <View style={styles.previewActions}>
              <Pressable onPress={handleRetake} style={styles.secondaryPreviewButton}>
                <Text style={styles.secondaryPreviewText}>Rudia</Text>
              </Pressable>
              <Pressable onPress={handleUsePhoto} style={styles.primaryPreviewButton}>
                <Text style={styles.primaryPreviewText}>
                  {previewAccepted ? 'Hifadhi picha hii' : 'Hifadhi hata hivyo'}
                </Text>
              </Pressable>
            </View>
          ) : (
            <Pressable
              onPress={() => void handleTakePicture()}
              disabled={!permission?.granted || isAnalyzing}
              style={[styles.statusRow, isAnalyzing && styles.captureButtonDisabled]}
            >
              {isAnalyzing ? (
                <>
                  <ActivityIndicator color="#ffffff" />
                  <Text style={styles.statusText}>Inachambua picha...</Text>
                </>
              ) : (
                <Text style={styles.statusText}>Piga picha</Text>
              )}
            </Pressable>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#09111c',
  },
  topBar: {
    paddingTop: 56,
    paddingHorizontal: 18,
    paddingBottom: 12,
  },
  topBarCopy: {
    marginTop: 14,
  },
  secondaryButton: {
    alignSelf: 'flex-start',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: '#12263c',
  },
  secondaryButtonText: {
    color: '#d7e5f6',
    fontWeight: '700',
  },
  title: {
    color: '#ffffff',
    fontSize: 24,
    fontWeight: '800',
    marginBottom: 6,
  },
  subtitle: {
    color: '#b7c7d9',
    fontSize: 14,
    lineHeight: 20,
  },
  permissionCard: {
    flex: 1,
    margin: 20,
    borderRadius: 24,
    backgroundColor: '#ffffff',
    padding: 24,
    justifyContent: 'center',
  },
  permissionTitle: {
    fontSize: 24,
    fontWeight: '800',
    color: '#10253d',
    marginBottom: 12,
  },
  permissionText: {
    fontSize: 15,
    lineHeight: 22,
    color: '#50657f',
    marginBottom: 18,
  },
  cameraShell: {
    flex: 1,
    marginHorizontal: 16,
    borderRadius: 28,
    overflow: 'hidden',
    backgroundColor: '#000000',
  },
  camera: {
    flex: 1,
  },
  previewShell: {
    flex: 1,
    backgroundColor: '#000000',
  },
  previewImage: {
    flex: 1,
    width: '100%',
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 48,
    paddingBottom: 32,
    backgroundColor: 'rgba(0, 0, 0, 0.14)',
  },
  frameGuide: {
    width: '70%',
    height: '52%',
    borderRadius: 18,
    backgroundColor: 'transparent',
    position: 'relative',
  },
  corner: {
    position: 'absolute',
    width: 36,
    height: 36,
    borderColor: '#7fd6a3',
  },
  topLeft: {
    top: 0,
    left: 0,
    borderTopWidth: 4,
    borderLeftWidth: 4,
    borderTopLeftRadius: 10,
  },
  topRight: {
    top: 0,
    right: 0,
    borderTopWidth: 4,
    borderRightWidth: 4,
    borderTopRightRadius: 10,
  },
  bottomLeft: {
    bottom: 0,
    left: 0,
    borderBottomWidth: 4,
    borderLeftWidth: 4,
    borderBottomLeftRadius: 10,
  },
  bottomRight: {
    right: 0,
    bottom: 0,
    borderBottomWidth: 4,
    borderRightWidth: 4,
    borderBottomRightRadius: 10,
  },
  guideCard: {
    width: '88%',
    borderRadius: 20,
    padding: 16,
    backgroundColor: 'rgba(8, 17, 28, 0.82)',
  },
  progressText: {
    color: '#7fd6a3',
    fontSize: 12,
    fontWeight: '800',
    marginBottom: 8,
    textTransform: 'uppercase',
  },
  guideTitle: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '800',
    marginBottom: 6,
  },
  guideText: {
    color: '#d2deea',
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 6,
  },
  guideNote: {
    color: '#8fc2ff',
    fontSize: 13,
    lineHeight: 18,
  },
  directionBadge: {
    marginTop: 10,
    borderRadius: 14,
    backgroundColor: 'rgba(127, 214, 163, 0.14)',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  directionBadgeLabel: {
    color: '#9ec7ff',
    fontSize: 11,
    fontWeight: '700',
    marginBottom: 2,
    textTransform: 'uppercase',
  },
  directionBadgeValue: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '800',
  },
  bottomArea: {
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 26,
  },
  feedback: {
    minHeight: 44,
    color: '#f4f7fb',
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 12,
  },
  statusRow: {
    minHeight: 52,
    borderRadius: 18,
    backgroundColor: '#1b65d6',
    paddingHorizontal: 18,
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 10,
  },
  previewActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  secondaryPreviewButton: {
    flex: 1,
    minHeight: 52,
    borderRadius: 18,
    backgroundColor: '#2a3a50',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  secondaryPreviewText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '800',
  },
  primaryPreviewButton: {
    flex: 1,
    minHeight: 52,
    borderRadius: 18,
    backgroundColor: '#1b65d6',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  primaryPreviewText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '800',
  },
  captureButtonDisabled: {
    opacity: 0.7,
  },
  statusText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '800',
  },
  primaryButton: {
    borderRadius: 16,
    backgroundColor: '#1b65d6',
    paddingVertical: 16,
    alignItems: 'center',
  },
  primaryButtonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '800',
  },
});
