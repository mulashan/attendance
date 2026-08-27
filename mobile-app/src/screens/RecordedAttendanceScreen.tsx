import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  buildIpCameraSnapshotPreviewUrl,
  fetchRecordedAttendance,
  recognizeAttendanceFromIpCamera,
} from '../services/api';
import {
  AttendanceRecognitionResponse,
  InstitutionOption,
  RecordedAttendanceResponse,
} from '../types';

type RecordedAttendanceScreenProps = {
  lockedInstitution?: InstitutionOption | null;
  isActive?: boolean;
};

const LIVE_STREAM_REFRESH_MS = 1000;
const AUTO_RECOGNIZE_INTERVAL_MS = 5000;

function formatDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function addDays(dateText: string, days: number): string {
  const date = new Date(`${dateText}T12:00:00`);
  date.setDate(date.getDate() + days);
  return formatDate(date);
}

function formatTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return date.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getRecognitionDisplayError(message: string): string {
  const normalizedMessage = message.toLowerCase();
  if (
    normalizedMessage.includes('hakuna uso uliogunduliwa') ||
    normalizedMessage.includes('422')
  ) {
    return 'Hakuna uso uliogunduliwa kwenye live camera kwa sasa.';
  }

  return message;
}

export function RecordedAttendanceScreen({
  lockedInstitution = null,
  isActive = true,
}: RecordedAttendanceScreenProps) {
  const defaultIpCameraSnapshotUrl = process.env.EXPO_PUBLIC_IP_CAMERA_SNAPSHOT_URL || '';
  const today = useMemo(() => formatDate(new Date()), []);
  const [selectedDate, setSelectedDate] = useState(today);
  const [ipCameraSnapshotUrl, setIpCameraSnapshotUrl] = useState(defaultIpCameraSnapshotUrl);
  const [liveFrameVersion, setLiveFrameVersion] = useState(0);
  const [isLiveStreamPaused, setIsLiveStreamPaused] = useState(false);
  const [liveStreamError, setLiveStreamError] = useState<string | null>(null);
  const [isAutoRecognizing, setIsAutoRecognizing] = useState(true);
  const [isRecognizing, setIsRecognizing] = useState(false);
  const [recognitionResult, setRecognitionResult] =
    useState<AttendanceRecognitionResponse | null>(null);
  const [recognitionError, setRecognitionError] = useState<string | null>(null);
  const [response, setResponse] = useState<RecordedAttendanceResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [recordsError, setRecordsError] = useState<string | null>(null);
  const [previewImage, setPreviewImage] = useState<{ uri: string; title: string } | null>(null);
  const isRecognitionRequestInFlightRef = useRef(false);

  useEffect(() => {
    if (!isActive) {
      return;
    }

    void loadRecords(false);
  }, [isActive, selectedDate, lockedInstitution?.id]);

  useEffect(() => {
    if (!isActive) {
      return;
    }

    const intervalId = setInterval(() => {
      void loadRecords(false);
    }, 5000);

    return () => clearInterval(intervalId);
  }, [isActive, selectedDate, lockedInstitution?.id]);

  useEffect(() => {
    if (!isActive || isLiveStreamPaused || !ipCameraSnapshotUrl.trim()) {
      return;
    }

    const intervalId = setInterval(() => {
      setLiveFrameVersion(Date.now());
    }, LIVE_STREAM_REFRESH_MS);

    return () => clearInterval(intervalId);
  }, [isActive, isLiveStreamPaused, ipCameraSnapshotUrl]);

  useEffect(() => {
    if (!isActive || !isAutoRecognizing || !lockedInstitution || !ipCameraSnapshotUrl.trim()) {
      return;
    }

    void runRecognition(false);
    const intervalId = setInterval(() => {
      void runRecognition(false);
    }, AUTO_RECOGNIZE_INTERVAL_MS);

    return () => clearInterval(intervalId);
  }, [isActive, isAutoRecognizing, lockedInstitution?.id, ipCameraSnapshotUrl]);

  const liveStreamUrl = useMemo(() => {
    const cleanUrl = ipCameraSnapshotUrl.trim();
    if (!cleanUrl) {
      return '';
    }

    return buildIpCameraSnapshotPreviewUrl(cleanUrl, liveFrameVersion);
  }, [ipCameraSnapshotUrl, liveFrameVersion]);

  async function loadRecords(showAlert = true) {
    if (!lockedInstitution) {
      setResponse(null);
      setRecordsError(null);
      return;
    }

    try {
      setIsLoading(true);
      const data = await fetchRecordedAttendance(lockedInstitution.id, selectedDate);
      setResponse(data);
      setRecordsError(null);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Imeshindikana kupata recorded attendance.';
      setRecordsError(message);
      if (showAlert) {
        Alert.alert('Recorded attendance haijapatikana', message);
      }
    } finally {
      setIsLoading(false);
    }
  }

  function buildFreshRecognitionUrl() {
    const cleanUrl = ipCameraSnapshotUrl.trim();
    const separator = cleanUrl.includes('?') ? '&' : '?';
    return `${cleanUrl}${separator}ts=${Date.now()}`;
  }

  async function runRecognition(showAlert = true) {
    if (!lockedInstitution) {
      if (showAlert) {
        Alert.alert('Institution inahitajika', 'Login tena ili institution itambulike.');
      }
      return;
    }

    if (!ipCameraSnapshotUrl.trim()) {
      if (showAlert) {
        Alert.alert('IP camera URL inahitajika', 'Weka snapshot URL ya camera kwanza.');
      }
      return;
    }

    if (isRecognitionRequestInFlightRef.current) {
      return;
    }

    try {
      isRecognitionRequestInFlightRef.current = true;
      setIsRecognizing(true);
      const result = await recognizeAttendanceFromIpCamera(
        buildFreshRecognitionUrl(),
        lockedInstitution.id,
      );
      setRecognitionResult(result);
      setRecognitionError(null);
      await loadRecords(false);
      if (showAlert) {
        Alert.alert('Recognition imekamilika', result.message);
      }
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Recognition kutoka live camera imeshindikana.';
      const displayMessage = getRecognitionDisplayError(message);
      setRecognitionResult(null);
      setRecognitionError(displayMessage);
      if (showAlert) {
        Alert.alert('Recognition imeshindikana', displayMessage);
      }
    } finally {
      setIsRecognizing(false);
      isRecognitionRequestInFlightRef.current = false;
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.hero}>
        <Text style={styles.eyebrow}>Recorded Attendance</Text>
        <Text style={styles.title}>Wanafunzi waliomarkiwa</Text>
        <Text style={styles.description}>
          Angalia attendance iliyosaveiwa kwenye local server kwa siku uliyochagua.
        </Text>
      </View>

      <View style={styles.liveStreamCard}>
        <View style={styles.liveStreamHeader}>
          <View style={styles.liveStreamTitleGroup}>
            <Text style={styles.sectionTitle}>Live camera</Text>
            <Text style={styles.liveStreamStatus}>
              {isLiveStreamPaused ? 'Imesitishwa' : 'Inaonyesha live'}
            </Text>
          </View>
          <Pressable
            onPress={() => {
              setIsLiveStreamPaused((current) => !current);
              setLiveFrameVersion(Date.now());
            }}
            disabled={!ipCameraSnapshotUrl.trim()}
            style={[
              styles.liveToggleButton,
              isLiveStreamPaused && styles.liveToggleButtonPaused,
              !ipCameraSnapshotUrl.trim() && styles.liveToggleButtonDisabled,
            ]}
          >
            <Text style={styles.liveToggleButtonText}>
              {isLiveStreamPaused ? 'Resume' : 'Pause'}
            </Text>
          </Pressable>
        </View>

        <TextInput
          value={ipCameraSnapshotUrl}
          onChangeText={(value) => {
            setIpCameraSnapshotUrl(value);
            setLiveFrameVersion(Date.now());
            setLiveStreamError(null);
            setRecognitionResult(null);
            setRecognitionError(null);
          }}
          placeholder="http://camera-ip/snapshot.jpg"
          placeholderTextColor="rgba(255, 255, 255, 0.65)"
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          style={styles.urlInput}
        />

        <View style={styles.liveFrame}>
          {liveStreamUrl ? (
            <Image
              key={liveStreamUrl}
              source={{ uri: liveStreamUrl }}
              style={styles.liveImage}
              resizeMode="cover"
              onError={() =>
                setLiveStreamError(
                  'Camera stream haijafunguka. Hakikisha URL na network ziko sawa.',
                )
              }
              onLoad={() => setLiveStreamError(null)}
            />
          ) : (
            <View style={styles.livePlaceholder}>
              <Text style={styles.livePlaceholderText}>Weka IP camera snapshot URL.</Text>
            </View>
          )}
        </View>

        {liveStreamError ? <Text style={styles.liveErrorText}>{liveStreamError}</Text> : null}

        <View style={styles.recognitionActions}>
          <Pressable
            onPress={() => void runRecognition(true)}
            disabled={isRecognizing || !lockedInstitution || !ipCameraSnapshotUrl.trim()}
            style={[
              styles.recognitionButton,
              (isRecognizing || !lockedInstitution || !ipCameraSnapshotUrl.trim()) &&
                styles.recognitionButtonDisabled,
            ]}
          >
            {isRecognizing && !isAutoRecognizing ? (
              <ActivityIndicator color="#ffffff" />
            ) : (
              <Text style={styles.recognitionButtonText}>Scan now</Text>
            )}
          </Pressable>

          <Pressable
            onPress={() => setIsAutoRecognizing((current) => !current)}
            disabled={!lockedInstitution || !ipCameraSnapshotUrl.trim()}
            style={[
              styles.recognitionButton,
              isAutoRecognizing ? styles.autoRecognizeStopButton : styles.autoRecognizeButton,
              (!lockedInstitution || !ipCameraSnapshotUrl.trim()) &&
                styles.recognitionButtonDisabled,
            ]}
          >
            <Text style={styles.recognitionButtonText}>
              {isAutoRecognizing ? 'Stop auto' : 'Auto recognize'}
            </Text>
          </Pressable>
        </View>

        {recognitionResult || recognitionError || isAutoRecognizing ? (
          <View style={styles.recognitionStatusCard}>
            <Text style={styles.recognitionStatusTitle}>
              {isAutoRecognizing ? 'Auto recognition inaendelea' : 'Matokeo ya recognition'}
            </Text>
            {recognitionResult ? (
              <>
                <Text style={styles.recognitionStatusText}>{recognitionResult.message}</Text>
                <Text style={styles.recognitionStatusText}>
                  Nyuso: {recognitionResult.detected_faces_count ?? 0} • Matches:{' '}
                  {recognitionResult.matched_students_count ?? 0} • Unknown:{' '}
                  {recognitionResult.unmatched_faces_count ?? 0}
                </Text>
              </>
            ) : null}
            {isAutoRecognizing && !recognitionResult && !recognitionError ? (
              <Text style={styles.recognitionStatusText}>
                Inasubiri snapshot inayofuata kutoka live camera...
              </Text>
            ) : null}
            {recognitionError ? (
              <Text style={styles.recognitionErrorText}>{recognitionError}</Text>
            ) : null}
          </View>
        ) : null}
      </View>

      <View style={styles.controls}>
        <Pressable
          onPress={() => setSelectedDate((current) => addDays(current, -1))}
          style={styles.dateButton}
        >
          <Text style={styles.dateButtonText}>Previous</Text>
        </Pressable>
        <View style={styles.dateBox}>
          <Text style={styles.dateLabel}>Date</Text>
          <Text style={styles.dateText}>{selectedDate}</Text>
        </View>
        <Pressable
          onPress={() => setSelectedDate((current) => addDays(current, 1))}
          style={styles.dateButton}
        >
          <Text style={styles.dateButtonText}>Next</Text>
        </Pressable>
      </View>

      <Pressable onPress={() => void loadRecords(true)} style={styles.refreshButton}>
        {isLoading ? (
          <ActivityIndicator color="#ffffff" />
        ) : (
          <Text style={styles.refreshText}>Refresh</Text>
        )}
      </Pressable>

      {recordsError ? (
        <View style={styles.errorCard}>
          <Text style={styles.errorTitle}>Recorded attendance haijapatikana</Text>
          <Text style={styles.errorText}>{recordsError}</Text>
        </View>
      ) : null}

      <View style={styles.summaryCard}>
        <Text style={styles.summaryLabel}>Jumla waliomarkiwa</Text>
        <Text style={styles.summaryValue}>{response?.total_records ?? 0}</Text>
      </View>

      <Text style={styles.sectionTitle}>Waliotambuliwa</Text>
      <View style={styles.list}>
        {isLoading && !response ? (
          <Text style={styles.emptyText}>Inapakia attendance...</Text>
        ) : response && response.records.length > 0 ? (
          response.records.map((record, index) => (
            <View key={record.id} style={styles.recordRow}>
              <Pressable
                onPress={() =>
                  setPreviewImage({
                    uri: record.image_url,
                    title: record.student_name,
                  })
                }
                style={styles.recordImageButton}
              >
                <Image source={{ uri: record.image_url }} style={styles.recordImage} />
              </Pressable>
              <View style={styles.recordDetails}>
                <Text style={styles.recordName}>{record.student_name}</Text>
                <Text style={styles.recordMeta}>
                  #{index + 1} • ID: {record.remote_student_id ?? 'N/A'} •{' '}
                  {formatTime(record.recorded_at)}
                </Text>
              </View>
              <Text style={styles.confidenceText}>
                {typeof record.confidence_score === 'number'
                  ? record.confidence_score.toFixed(2)
                  : 'N/A'}
              </Text>
            </View>
          ))
        ) : (
          <Text style={styles.emptyText}>Hakuna attendance iliyorekodiwa kwa siku hii.</Text>
        )}
      </View>

      <View style={styles.unknownHeader}>
        <View>
          <Text style={styles.sectionTitle}>Nyuso ambazo hazikutambulika</Text>
          <Text style={styles.sectionHint}>
            Picha hizi zinathibitisha camera imeona uso, lakini haijapata match kwenye database.
          </Text>
        </View>
        <View style={styles.unknownBadge}>
          <Text style={styles.unknownBadgeText}>{response?.unknown_faces_total ?? 0}</Text>
        </View>
      </View>

      <View style={styles.list}>
        {response && response.unknown_faces?.length > 0 ? (
          response.unknown_faces.map((record) => (
            <View key={record.id} style={styles.recordRow}>
              <Pressable
                onPress={() =>
                  setPreviewImage({
                    uri: record.image_url,
                    title: record.student_name,
                  })
                }
                style={styles.recordImageButton}
              >
                <Image source={{ uri: record.image_url }} style={styles.recordImage} />
              </Pressable>
              <View style={styles.recordDetails}>
                <Text style={styles.recordName}>{record.student_name}</Text>
                <Text style={styles.recordMeta}>{formatTime(record.recorded_at)}</Text>
              </View>
              <Text style={styles.unknownText}>Unknown</Text>
            </View>
          ))
        ) : (
          <Text style={styles.emptyText}>Hakuna picha ya uso usiotambulika kwa siku hii.</Text>
        )}
      </View>

      <Modal
        visible={Boolean(previewImage)}
        transparent
        animationType="fade"
        onRequestClose={() => setPreviewImage(null)}
      >
        <View style={styles.previewOverlay}>
          <View style={styles.previewHeader}>
            <Text style={styles.previewTitle}>{previewImage?.title ?? 'Picha'}</Text>
            <Pressable onPress={() => setPreviewImage(null)} style={styles.previewCloseButton}>
              <Text style={styles.previewCloseText}>Funga</Text>
            </Pressable>
          </View>
          {previewImage ? (
            <Image
              source={{ uri: previewImage.uri }}
              style={styles.previewImage}
              resizeMode="contain"
            />
          ) : null}
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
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
    color: '#ffffff',
    fontSize: 30,
    fontWeight: '800',
    lineHeight: 38,
    marginBottom: 10,
  },
  description: {
    color: '#ffffff',
    fontSize: 15,
    lineHeight: 22,
  },
  liveStreamCard: {
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    padding: 14,
    marginBottom: 16,
  },
  liveStreamHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 12,
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  liveStreamTitleGroup: {
    flex: 1,
  },
  liveStreamStatus: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '800',
    marginTop: -5,
  },
  liveToggleButton: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 42,
    minWidth: 86,
    borderRadius: 14,
    backgroundColor: '#b9432f',
    paddingHorizontal: 14,
  },
  liveToggleButtonPaused: {
    backgroundColor: '#1b8f57',
  },
  liveToggleButtonDisabled: {
    opacity: 0.5,
  },
  liveToggleButtonText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '900',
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
  liveFrame: {
    aspectRatio: 16 / 9,
    width: '100%',
    borderRadius: 14,
    backgroundColor: 'rgba(0, 0, 0, 0.24)',
    overflow: 'hidden',
  },
  liveImage: {
    width: '100%',
    height: '100%',
    backgroundColor: 'rgba(0, 0, 0, 0.24)',
  },
  livePlaceholder: {
    alignItems: 'center',
    height: '100%',
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  livePlaceholderText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '800',
    textAlign: 'center',
  },
  liveErrorText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '800',
    lineHeight: 17,
    marginTop: 10,
  },
  recognitionActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
  },
  recognitionButton: {
    alignItems: 'center',
    backgroundColor: '#1b65d6',
    borderRadius: 14,
    flex: 1,
    justifyContent: 'center',
    minHeight: 48,
    paddingHorizontal: 10,
  },
  autoRecognizeButton: {
    backgroundColor: '#1b8f57',
  },
  autoRecognizeStopButton: {
    backgroundColor: '#b9432f',
  },
  recognitionButtonDisabled: {
    opacity: 0.5,
  },
  recognitionButtonText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '900',
    textAlign: 'center',
  },
  recognitionStatusCard: {
    borderRadius: 14,
    backgroundColor: 'rgba(0, 0, 0, 0.18)',
    marginTop: 12,
    padding: 12,
  },
  recognitionStatusTitle: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '900',
    marginBottom: 6,
  },
  recognitionStatusText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '700',
    lineHeight: 17,
  },
  recognitionErrorText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '800',
    lineHeight: 17,
  },
  controls: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 12,
  },
  dateButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 52,
    borderRadius: 14,
    backgroundColor: '#1b65d6',
  },
  dateButtonText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '800',
  },
  dateBox: {
    flex: 1.35,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 52,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
  },
  dateLabel: {
    color: 'rgba(255, 255, 255, 0.82)',
    fontSize: 11,
    fontWeight: '800',
    textTransform: 'uppercase',
  },
  dateText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '800',
    marginTop: 2,
  },
  refreshButton: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 50,
    borderRadius: 14,
    backgroundColor: '#1b8f57',
    marginBottom: 14,
  },
  refreshText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '800',
  },
  errorCard: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.35)',
    backgroundColor: 'rgba(185, 67, 47, 0.35)',
    padding: 14,
    marginBottom: 14,
  },
  errorTitle: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '900',
    marginBottom: 6,
  },
  errorText: {
    color: '#ffffff',
    fontSize: 13,
    lineHeight: 18,
  },
  summaryCard: {
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    padding: 16,
    marginBottom: 14,
  },
  summaryLabel: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '800',
    textTransform: 'uppercase',
  },
  summaryValue: {
    color: '#ffffff',
    fontSize: 34,
    fontWeight: '900',
    marginTop: 6,
  },
  sectionTitle: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '900',
    marginBottom: 10,
  },
  list: {
    gap: 10,
    marginBottom: 18,
  },
  recordRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    padding: 12,
  },
  recordImageButton: {
    width: 52,
    height: 52,
    borderRadius: 10,
    marginRight: 12,
    overflow: 'hidden',
  },
  recordImage: {
    width: '100%',
    height: '100%',
    borderRadius: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
  },
  recordDetails: {
    flex: 1,
  },
  recordName: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '900',
    marginBottom: 3,
  },
  recordMeta: {
    color: '#ffffff',
    fontSize: 12,
    lineHeight: 17,
  },
  confidenceText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '800',
    marginLeft: 10,
  },
  unknownHeader: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    gap: 12,
    justifyContent: 'space-between',
    marginTop: 4,
    marginBottom: 10,
  },
  sectionHint: {
    color: '#ffffff',
    fontSize: 12,
    lineHeight: 17,
    marginTop: -4,
  },
  unknownBadge: {
    minWidth: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#b9432f',
  },
  unknownBadgeText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '900',
  },
  unknownText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '900',
    marginLeft: 10,
    textTransform: 'uppercase',
  },
  emptyText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '700',
    lineHeight: 22,
    paddingVertical: 20,
    textAlign: 'center',
  },
  previewOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.92)',
    paddingHorizontal: 14,
    paddingTop: 46,
    paddingBottom: 24,
  },
  previewHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  previewTitle: {
    color: '#ffffff',
    flex: 1,
    fontSize: 16,
    fontWeight: '900',
    marginRight: 12,
  },
  previewCloseButton: {
    borderRadius: 14,
    backgroundColor: '#b9432f',
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  previewCloseText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '900',
  },
  previewImage: {
    flex: 1,
    width: '100%',
  },
});
