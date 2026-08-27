import { useCameraPermissions } from 'expo-camera';
import { Camera, CameraType } from 'expo-camera/legacy';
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
import { buildIpCameraSnapshotPreviewUrl } from '../services/api';

type AttendanceCaptureModalProps = {
  visible: boolean;
  isSubmitting: boolean;
  sourceMode?: 'phone' | 'ipCamera';
  ipCameraSnapshotUrl?: string;
  onClose: () => void;
  onUsePhoto: (uri: string) => void;
};

export function AttendanceCaptureModal({
  visible,
  isSubmitting,
  sourceMode = 'phone',
  ipCameraSnapshotUrl = '',
  onClose,
  onUsePhoto,
}: AttendanceCaptureModalProps) {
  const [permission, requestPermission] = useCameraPermissions();
  const [previewUri, setPreviewUri] = useState<string | null>(null);
  const [liveIpCameraUri, setLiveIpCameraUri] = useState<string | null>(null);
  const [ipCameraError, setIpCameraError] = useState<string | null>(null);
  const [isCapturing, setIsCapturing] = useState(false);
  const isIpCameraMode = sourceMode === 'ipCamera';
  const cameraRef = useRef<Camera | null>(null);

  useEffect(() => {
    if (visible) {
      setPreviewUri(null);
      setIpCameraError(null);
      setIsCapturing(false);
    }
  }, [visible]);

  useEffect(() => {
    if (!visible || !isIpCameraMode || !ipCameraSnapshotUrl.trim() || previewUri) {
      setLiveIpCameraUri(null);
      return;
    }

    const refreshLiveFrame = () => {
      setLiveIpCameraUri(buildIpCameraSnapshotPreviewUrl(ipCameraSnapshotUrl, Date.now()));
    };

    refreshLiveFrame();
    const intervalId = setInterval(refreshLiveFrame, 1000);

    return () => clearInterval(intervalId);
  }, [visible, isIpCameraMode, ipCameraSnapshotUrl, previewUri]);

  async function handleRequestPermission() {
    const result = await requestPermission();
    if (!result.granted) {
      return;
    }
  }

  async function handleTakePicture() {
    if (isIpCameraMode) {
      const cleanUrl = ipCameraSnapshotUrl.trim();
      if (!cleanUrl) {
        return;
      }
      setPreviewUri(buildIpCameraSnapshotPreviewUrl(cleanUrl, Date.now()));
      return;
    }

    if (!cameraRef.current || isCapturing || isSubmitting) {
      return;
    }

    try {
      setIsCapturing(true);
      const picture = await cameraRef.current.takePictureAsync({
        quality: 0.9,
        skipProcessing: false,
      });

      if (picture?.uri) {
        setPreviewUri(picture.uri);
      }
    } finally {
      setIsCapturing(false);
    }
  }

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen">
      <View style={styles.container}>
        <View style={styles.topBar}>
          <Pressable onPress={onClose} style={styles.secondaryButton}>
            <Text style={styles.secondaryButtonText}>Funga</Text>
          </Pressable>
          <View style={styles.topBarCopy}>
            <Text style={styles.title}>Attendance Scan</Text>
            <Text style={styles.subtitle}>
              {isIpCameraMode
                ? 'Capture picha kutoka IP camera kwa recognition.'
                : 'Piga picha moja ya uso kwa recognition.'}
            </Text>
          </View>
        </View>

        {isIpCameraMode ? (
          <View style={styles.cameraShell}>
            {previewUri ? (
              <Image
                source={{ uri: previewUri }}
                style={styles.previewImage}
                onError={() =>
                  setIpCameraError(
                    'Camera snapshot haijafunguka. Hakikisha URL na network ziko sawa.',
                  )
                }
                onLoad={() => setIpCameraError(null)}
              />
            ) : liveIpCameraUri ? (
              <Image
                key={liveIpCameraUri}
                source={{ uri: liveIpCameraUri }}
                style={styles.previewImage}
                onError={() =>
                  setIpCameraError(
                    'Live camera haijafunguka. Hakikisha URL na local server ziko sawa.',
                  )
                }
                onLoad={() => setIpCameraError(null)}
              />
            ) : (
              <View style={styles.ipCameraPlaceholder}>
                <Text style={styles.ipCameraTitle}>IP Camera iko tayari</Text>
                <Text style={styles.ipCameraText}>
                  Bonyeza capture kuchukua snapshot kutoka camera ya network.
                </Text>
              </View>
            )}
          </View>
        ) : !permission?.granted ? (
          <View style={styles.permissionCard}>
            <Text style={styles.permissionTitle}>Camera permission inahitajika</Text>
            <Text style={styles.permissionText}>
              Ruhusu camera ili tupige picha ya attendance scan.
            </Text>
            <Pressable onPress={handleRequestPermission} style={styles.primaryButton}>
              <Text style={styles.primaryButtonText}>Ruhusu camera</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.cameraShell}>
            {previewUri ? (
              <Image source={{ uri: previewUri }} style={styles.previewImage} />
            ) : (
              <Camera
                ref={cameraRef}
                style={styles.camera}
                type={CameraType.back}
                ratio="4:3"
              />
            )}
          </View>
        )}

        <View style={styles.bottomArea}>
          <Text style={styles.note}>
            {previewUri
              ? 'Kagua picha. Ukiridhika bonyeza Tuma kwa recognition.'
              : isIpCameraMode
                ? ipCameraError || 'Hakikisha camera inaona mlango vizuri kisha capture snapshot.'
                : 'Weka uso vizuri ndani ya frame kisha piga picha.'}
          </Text>

          {previewUri ? (
            <View style={styles.actionRow}>
              <Pressable onPress={() => setPreviewUri(null)} style={styles.secondaryAction}>
                <Text style={styles.secondaryActionText}>Rudia</Text>
              </Pressable>
              <Pressable
                onPress={() => onUsePhoto(previewUri)}
                disabled={isSubmitting}
                style={[styles.primaryAction, isSubmitting && styles.buttonDisabled]}
              >
                {isSubmitting ? (
                  <ActivityIndicator color="#ffffff" />
                ) : (
                  <Text style={styles.primaryActionText}>Tuma kwa recognition</Text>
                )}
              </Pressable>
            </View>
          ) : (
            <Pressable
              onPress={() => void handleTakePicture()}
              disabled={
                isCapturing ||
                isSubmitting ||
                (!isIpCameraMode && !permission?.granted) ||
                (isIpCameraMode && !ipCameraSnapshotUrl.trim())
              }
              style={[styles.primaryAction, (isCapturing || isSubmitting) && styles.buttonDisabled]}
            >
              {isCapturing ? (
                <ActivityIndicator color="#ffffff" />
              ) : (
                <Text style={styles.primaryActionText}>
                  {isIpCameraMode ? 'Capture IP camera' : 'Piga picha'}
                </Text>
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
  previewImage: {
    width: '100%',
    height: '100%',
  },
  ipCameraPlaceholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  ipCameraTitle: {
    color: '#ffffff',
    fontSize: 22,
    fontWeight: '800',
    marginBottom: 10,
    textAlign: 'center',
  },
  ipCameraText: {
    color: '#b7c7d9',
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
  bottomArea: {
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 118,
  },
  note: {
    minHeight: 42,
    color: '#f4f7fb',
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 12,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 12,
  },
  secondaryAction: {
    flex: 1,
    borderRadius: 18,
    backgroundColor: '#2a3a50',
    minHeight: 52,
    justifyContent: 'center',
    alignItems: 'center',
  },
  secondaryActionText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '800',
  },
  primaryAction: {
    flex: 1,
    borderRadius: 18,
    backgroundColor: '#1b65d6',
    minHeight: 52,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 16,
  },
  primaryActionText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '800',
    textAlign: 'center',
  },
  buttonDisabled: {
    opacity: 0.7,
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
