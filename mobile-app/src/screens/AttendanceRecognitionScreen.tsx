import { useEffect, useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { AttendanceCaptureModal } from '../components/AttendanceCaptureModal';
import { OptionPickerField } from '../components/OptionPickerField';
import {
  fetchInstitutions,
  recognizeAttendance,
  recognizeAttendanceFromIpCamera,
} from '../services/api';
import { AttendanceRecognitionResponse, InstitutionOption } from '../types';

type AttendanceRecognitionScreenProps = {
  lockedInstitution?: InstitutionOption | null;
  isActive?: boolean;
};

const LIVE_SCAN_INTERVAL_MS = 5000;

export function AttendanceRecognitionScreen({
  lockedInstitution = null,
  isActive = true,
}: AttendanceRecognitionScreenProps) {
  const defaultIpCameraSnapshotUrl = process.env.EXPO_PUBLIC_IP_CAMERA_SNAPSHOT_URL || '';
  const [institutions, setInstitutions] = useState<InstitutionOption[]>([]);
  const [selectedInstitution, setSelectedInstitution] = useState<InstitutionOption | null>(null);
  const [institutionsError, setInstitutionsError] = useState<string | null>(null);
  const [isInstitutionPickerOpen, setIsInstitutionPickerOpen] = useState(false);
  const [isLoadingInstitutions, setIsLoadingInstitutions] = useState(true);
  const [isCaptureOpen, setIsCaptureOpen] = useState(false);
  const [captureSource, setCaptureSource] = useState<'phone' | 'ipCamera'>('phone');
  const [ipCameraSnapshotUrl, setIpCameraSnapshotUrl] = useState(defaultIpCameraSnapshotUrl);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isLiveScanning, setIsLiveScanning] = useState(false);
  const [isAutoScanPaused, setIsAutoScanPaused] = useState(false);
  const [liveScanCount, setLiveScanCount] = useState(0);
  const [liveScanError, setLiveScanError] = useState<string | null>(null);
  const [result, setResult] = useState<AttendanceRecognitionResponse | null>(null);
  const liveScanIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const isLiveScanRequestInFlightRef = useRef(false);
  const liveScanSourceKeyRef = useRef<string | null>(null);

  useEffect(() => {
    void loadInstitutions();
  }, []);

  useEffect(() => {
    return () => {
      if (liveScanIntervalRef.current) {
        clearInterval(liveScanIntervalRef.current);
      }
      isLiveScanRequestInFlightRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!isActive || !selectedInstitution || !ipCameraSnapshotUrl.trim() || isAutoScanPaused) {
      stopLiveScan();
      return;
    }

    startLiveScan(false);
  }, [isActive, selectedInstitution?.id, ipCameraSnapshotUrl, isAutoScanPaused]);

  async function loadInstitutions() {
    try {
      setIsLoadingInstitutions(true);
      const response = await fetchInstitutions();
      const mergedInstitutions = lockedInstitution
        ? [
            lockedInstitution,
            ...response.institutions.filter((item) => item.id !== lockedInstitution.id),
          ]
        : response.institutions;

      setInstitutions(mergedInstitutions);
      setInstitutionsError(null);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Imeshindikana kupata institutions.';
      setInstitutionsError(message);
      Alert.alert('Institutions hazijapatikana', message);
    } finally {
      setIsLoadingInstitutions(false);
    }
  }

  useEffect(() => {
    if (!lockedInstitution || institutions.length === 0) {
      return;
    }

    const institutionToUse =
      institutions.find((item) => item.id === lockedInstitution.id) ?? lockedInstitution;

    if (selectedInstitution?.id === institutionToUse.id) {
      return;
    }

    setSelectedInstitution(institutionToUse);
    setResult(null);
  }, [institutions, lockedInstitution]);

  async function handleUsePhoto(uri: string) {
    if (!selectedInstitution) {
      Alert.alert('Institution inahitajika', 'Chagua institution kabla ya kufanya attendance scan.');
      return;
    }

    try {
      setIsSubmitting(true);
      const response =
        captureSource === 'ipCamera'
          ? await recognizeAttendanceFromIpCamera(uri, selectedInstitution.id)
          : await recognizeAttendance(uri, selectedInstitution.id);
      setResult(response);
      setIsCaptureOpen(false);
      Alert.alert('Recognition imekamilika', response.message);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Tatizo limetokea wakati wa recognition.';
      Alert.alert('Recognition imeshindikana', message);
    } finally {
      setIsSubmitting(false);
    }
  }

  function buildFreshSnapshotUrl() {
    const cleanUrl = ipCameraSnapshotUrl.trim();
    const separator = cleanUrl.includes('?') ? '&' : '?';
    return `${cleanUrl}${separator}ts=${Date.now()}`;
  }

  async function runLiveIpCameraScan() {
    if (!selectedInstitution || !ipCameraSnapshotUrl.trim()) {
      return;
    }

    if (isLiveScanRequestInFlightRef.current) {
      return;
    }

    try {
      isLiveScanRequestInFlightRef.current = true;
      const response = await recognizeAttendanceFromIpCamera(
        buildFreshSnapshotUrl(),
        selectedInstitution.id,
      );
      setResult(response);
      setLiveScanCount((current) => current + 1);
      setLiveScanError(null);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Live scan imeshindikana.';
      setLiveScanError(message);
    } finally {
      isLiveScanRequestInFlightRef.current = false;
    }
  }

  function stopLiveScan() {
    if (liveScanIntervalRef.current) {
      clearInterval(liveScanIntervalRef.current);
      liveScanIntervalRef.current = null;
    }
    isLiveScanRequestInFlightRef.current = false;
    liveScanSourceKeyRef.current = null;
    setIsLiveScanning(false);
  }

  function pauseLiveScan() {
    setIsAutoScanPaused(true);
    stopLiveScan();
  }

  function resumeLiveScan() {
    setIsAutoScanPaused(false);
    startLiveScan(true);
  }

  function startLiveScan(showAlerts: boolean) {
    if (!selectedInstitution) {
      if (showAlerts) {
        Alert.alert('Institution inahitajika', 'Chagua institution kabla ya kuanza live scan.');
      }
      return;
    }

    if (!ipCameraSnapshotUrl.trim()) {
      if (showAlerts) {
        Alert.alert(
          'IP camera URL inahitajika',
          'Weka snapshot URL ya camera kabla ya kuanza live scan.',
        );
      }
      return;
    }

    const sourceKey = `${selectedInstitution.id}:${ipCameraSnapshotUrl.trim()}`;
    if (liveScanIntervalRef.current && liveScanSourceKeyRef.current === sourceKey) {
      return;
    }

    stopLiveScan();
    liveScanSourceKeyRef.current = sourceKey;
    setLiveScanError(null);
    setLiveScanCount(0);
    setIsLiveScanning(true);
    void runLiveIpCameraScan();
    liveScanIntervalRef.current = setInterval(() => {
      void runLiveIpCameraScan();
    }, LIVE_SCAN_INTERVAL_MS);
  }

  return (
    <View style={styles.wrapper}>
      <View style={styles.hero}>
        <Text style={styles.eyebrow}>Automatic Attendance</Text>
        <Text style={styles.title}>Scan uso wa mwanafunzi</Text>
        <Text style={styles.description}>
          Chagua institution kwanza ili recognition na attendance viendeshwe ndani ya shule husika.
        </Text>
      </View>

      <View style={styles.card}>
        <OptionPickerField
          label="Institution"
          placeholder={lockedInstitution ? lockedInstitution.name : 'Chagua institution ya kuscan'}
          value={selectedInstitution}
          options={institutions}
          visible={isInstitutionPickerOpen}
          loading={isLoadingInstitutions}
          disabled={Boolean(lockedInstitution)}
          emptyMessage="Hakuna institution iliyopatikana bado."
          onOpen={() => {
            if (lockedInstitution) {
              return;
            }
            setIsInstitutionPickerOpen(true);
          }}
          onClose={() => setIsInstitutionPickerOpen(false)}
          onSelect={(institution) => {
            stopLiveScan();
            setIsAutoScanPaused(false);
            setSelectedInstitution(institution);
            setResult(null);
          }}
        />

        {institutionsError ? (
          <View style={styles.errorCard}>
            <Text style={styles.errorTitle}>Institution list haijapatikana</Text>
            <Text style={styles.errorText}>{institutionsError}</Text>
            <Pressable onPress={() => void loadInstitutions()} style={styles.retryButton}>
              <Text style={styles.retryButtonText}>Jaribu tena</Text>
            </Pressable>
          </View>
        ) : null}

        <Text style={styles.sectionTitle}>Attendance Recognition</Text>
        <Text style={styles.note}>
          Auto scan itaanza yenyewe ukiingia kwenye tab hii baada ya institution na IP camera URL kuwa tayari.
        </Text>

        <Text style={styles.inputLabel}>IP camera snapshot URL</Text>
        <TextInput
          value={ipCameraSnapshotUrl}
          onChangeText={(value) => {
            stopLiveScan();
            setIsAutoScanPaused(false);
            setIpCameraSnapshotUrl(value);
          }}
          placeholder="http://192.168.88.50/snapshot.jpg"
          placeholderTextColor="rgba(255, 255, 255, 0.65)"
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          style={styles.urlInput}
        />

        <View style={styles.actionStack}>
          {isLiveScanning || isAutoScanPaused ? (
            <Pressable
              onPress={isLiveScanning ? pauseLiveScan : resumeLiveScan}
              style={[
                styles.primaryButton,
                isLiveScanning ? styles.stopLiveButton : styles.liveCameraButton,
                (!selectedInstitution || !ipCameraSnapshotUrl.trim()) &&
                  !isLiveScanning &&
                  styles.primaryButtonDisabled,
              ]}
            >
              <Text style={styles.primaryButtonText}>
                {isLiveScanning ? 'Sitisha auto scan' : 'Endelea auto scan'}
              </Text>
            </Pressable>
          ) : null}

          <Pressable
            onPress={() => {
              if (!selectedInstitution) {
                Alert.alert(
                  'Institution inahitajika',
                  'Chagua institution kabla ya kutumia IP camera.',
                );
                return;
              }
              if (!ipCameraSnapshotUrl.trim()) {
                Alert.alert(
                  'IP camera URL inahitajika',
                  'Weka snapshot URL ya camera, mfano http://camera-ip/snapshot.jpg.',
                );
                return;
              }
              setCaptureSource('ipCamera');
              setIsCaptureOpen(true);
            }}
            style={[
              styles.primaryButton,
              styles.ipCameraButton,
              (!selectedInstitution || !ipCameraSnapshotUrl.trim()) &&
                styles.primaryButtonDisabled,
            ]}
          >
            <Text style={styles.primaryButtonText}>Capture kutoka IP camera</Text>
          </Pressable>

          <Pressable
          onPress={() => {
            if (!selectedInstitution) {
              Alert.alert(
                'Institution inahitajika',
                'Chagua institution kabla ya kufungua camera ya attendance.',
              );
              return;
            }
            setCaptureSource('phone');
            setIsCaptureOpen(true);
          }}
            style={[styles.primaryButton, !selectedInstitution && styles.primaryButtonDisabled]}
          >
            <Text style={styles.primaryButtonText}>Tumia camera ya simu</Text>
          </Pressable>
        </View>

        {isLiveScanning || liveScanCount > 0 || liveScanError ? (
          <View style={styles.liveStatusCard}>
            <Text style={styles.liveStatusTitle}>
              {isLiveScanning ? 'Auto scan inaendelea' : 'Auto scan imesimama'}
            </Text>
            <Text style={styles.liveStatusText}>
              Snapshots zilizochunguzwa: {liveScanCount}
            </Text>
            {liveScanError ? (
              <Text style={styles.liveStatusError}>{liveScanError}</Text>
            ) : null}
          </View>
        ) : null}

        {result ? (
          <View style={styles.resultCard}>
            <Text style={styles.resultLabel}>Matokeo ya mwisho</Text>
            <Text style={styles.resultMessage}>{result.message}</Text>
            <Text style={styles.resultLine}>Status: {result.status}</Text>
            <Text style={styles.resultLine}>
              Nyuso zilizodetected: {result.detected_faces_count ?? 'N/A'}
            </Text>
            <Text style={styles.resultLine}>
              Wanafunzi waliotambuliwa: {result.matched_students_count ?? 0}
            </Text>
            <Text style={styles.resultLine}>
              Wamenakiliwa: {result.saved_attendance_count ?? result.matched_students_count ?? 0}
            </Text>
            <Text style={styles.resultLine}>
              Tayari walinakiliwa leo: {result.duplicate_attendance_count ?? 0}
            </Text>
            <Text style={styles.resultLine}>
              Hawajatambuliwa: {result.unmatched_faces_count ?? 0}
            </Text>
            {result.matches && result.matches.length > 0 ? (
              <Text style={styles.resultSubheading}>Majina yaliyotambuliwa</Text>
            ) : null}
            {result.matches?.map((match) => (
              <View key={match.matched_student_id} style={styles.matchRow}>
                <Text style={styles.matchName}>{match.matched_student_name}</Text>
                <Text style={styles.matchConfidence}>
                  {match.confidence_score.toFixed(4)}
                </Text>
              </View>
            ))}
          </View>
        ) : null}
      </View>

      <AttendanceCaptureModal
        visible={isCaptureOpen}
        isSubmitting={isSubmitting}
        sourceMode={captureSource}
        ipCameraSnapshotUrl={ipCameraSnapshotUrl}
        onClose={() => setIsCaptureOpen(false)}
        onUsePhoto={handleUsePhoto}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    padding: 20,
    paddingBottom: 40,
    backgroundColor: '#17a2b8',
  },
  hero: {
    marginTop: 10,
    marginBottom: 20,
  },
  eyebrow: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 8,
    textTransform: 'uppercase',
  },
  title: {
    fontSize: 30,
    lineHeight: 38,
    color: '#ffffff',
    fontWeight: '800',
    marginBottom: 10,
  },
  description: {
    fontSize: 15,
    lineHeight: 22,
    color: '#ffffff',
  },
  card: {
    backgroundColor: '#17a2b8',
    borderRadius: 24,
    padding: 18,
    shadowColor: '#0c6f7f',
    shadowOpacity: 0.16,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
    elevation: 3,
  },
  errorCard: {
    marginBottom: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.35)',
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    padding: 14,
  },
  errorTitle: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '800',
    marginBottom: 6,
  },
  errorText: {
    color: '#ffffff',
    fontSize: 13,
    lineHeight: 18,
  },
  retryButton: {
    alignSelf: 'flex-start',
    marginBottom: 4,
    marginTop: 12,
    borderRadius: 12,
    backgroundColor: '#b9432f',
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  retryButtonText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '800',
  },
  sectionTitle: {
    fontSize: 18,
    color: '#ffffff',
    fontWeight: '800',
    marginBottom: 10,
  },
  note: {
    color: '#ffffff',
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 16,
  },
  inputLabel: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '800',
    marginBottom: 8,
  },
  urlInput: {
    borderColor: 'rgba(255, 255, 255, 0.35)',
    borderRadius: 14,
    borderWidth: 1,
    color: '#ffffff',
    fontSize: 14,
    minHeight: 48,
    paddingHorizontal: 14,
    marginBottom: 12,
  },
  actionStack: {
    gap: 10,
  },
  primaryButton: {
    borderRadius: 16,
    backgroundColor: '#1b8f57',
    paddingVertical: 16,
    alignItems: 'center',
  },
  ipCameraButton: {
    backgroundColor: '#1b65d6',
  },
  liveCameraButton: {
    backgroundColor: '#6f42c1',
  },
  stopLiveButton: {
    backgroundColor: '#b9432f',
  },
  primaryButtonDisabled: {
    opacity: 0.7,
  },
  primaryButtonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '800',
  },
  resultCard: {
    marginTop: 18,
    padding: 16,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
  },
  liveStatusCard: {
    marginTop: 14,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.35)',
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
  },
  liveStatusTitle: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '800',
    marginBottom: 6,
  },
  liveStatusText: {
    color: '#ffffff',
    fontSize: 13,
    lineHeight: 18,
  },
  liveStatusError: {
    color: '#ffe5e0',
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 18,
    marginTop: 8,
  },
  resultLabel: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '800',
    textTransform: 'uppercase',
    marginBottom: 6,
  },
  resultMessage: {
    color: '#ffffff',
    fontSize: 15,
    lineHeight: 22,
    fontWeight: '700',
    marginBottom: 10,
  },
  resultLine: {
    color: '#ffffff',
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 4,
  },
  resultSubheading: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '800',
    marginTop: 12,
    textTransform: 'uppercase',
  },
  matchRow: {
    borderTopColor: 'rgba(255, 255, 255, 0.2)',
    borderTopWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 10,
    paddingTop: 10,
  },
  matchName: {
    color: '#ffffff',
    flex: 1,
    fontSize: 14,
    fontWeight: '800',
    marginRight: 10,
  },
  matchConfidence: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
  },
});
