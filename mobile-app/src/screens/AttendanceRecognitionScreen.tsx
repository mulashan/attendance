import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { AttendanceCaptureModal } from '../components/AttendanceCaptureModal';
import { recognizeAttendance } from '../services/api';
import { AttendanceRecognitionResponse } from '../types';

export function AttendanceRecognitionScreen() {
  const [isCaptureOpen, setIsCaptureOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [result, setResult] = useState<AttendanceRecognitionResponse | null>(null);

  async function handleUsePhoto(uri: string) {
    try {
      setIsSubmitting(true);
      const response = await recognizeAttendance(uri);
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

  return (
    <View style={styles.wrapper}>
      <View style={styles.hero}>
        <Text style={styles.eyebrow}>Automatic Attendance</Text>
        <Text style={styles.title}>Scan uso wa mwanafunzi</Text>
        <Text style={styles.description}>
          Piga picha moja, backend ifanye face detection, embedding, comparison, na marking ya
          attendance.
        </Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Attendance Recognition</Text>
        <Text style={styles.note}>
          Bonyeza button hapa chini kufungua camera ya attendance scan.
        </Text>

        <Pressable onPress={() => setIsCaptureOpen(true)} style={styles.primaryButton}>
          <Text style={styles.primaryButtonText}>Fungua camera ya attendance</Text>
        </Pressable>

        {result ? (
          <View style={styles.resultCard}>
            <Text style={styles.resultLabel}>Matokeo ya mwisho</Text>
            <Text style={styles.resultMessage}>{result.message}</Text>
            <Text style={styles.resultLine}>Status: {result.status}</Text>
            <Text style={styles.resultLine}>
              Student: {result.matched_student_name ?? 'Hakuna aliyematch'}
            </Text>
            <Text style={styles.resultLine}>
              Confidence:{' '}
              {typeof result.confidence_score === 'number'
                ? result.confidence_score.toFixed(4)
                : 'N/A'}
            </Text>
          </View>
        ) : null}
      </View>

      <AttendanceCaptureModal
        visible={isCaptureOpen}
        isSubmitting={isSubmitting}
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
  },
  hero: {
    marginTop: 10,
    marginBottom: 20,
  },
  eyebrow: {
    color: '#1b8f57',
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 8,
    textTransform: 'uppercase',
  },
  title: {
    fontSize: 30,
    lineHeight: 38,
    color: '#12253f',
    fontWeight: '800',
    marginBottom: 10,
  },
  description: {
    fontSize: 15,
    lineHeight: 22,
    color: '#536b87',
  },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 24,
    padding: 18,
    shadowColor: '#1b2b40',
    shadowOpacity: 0.08,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
    elevation: 3,
  },
  sectionTitle: {
    fontSize: 18,
    color: '#17304e',
    fontWeight: '800',
    marginBottom: 10,
  },
  note: {
    color: '#5a7190',
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 16,
  },
  primaryButton: {
    borderRadius: 16,
    backgroundColor: '#1b8f57',
    paddingVertical: 16,
    alignItems: 'center',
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
    backgroundColor: '#eff7f1',
  },
  resultLabel: {
    color: '#1b8f57',
    fontSize: 12,
    fontWeight: '800',
    textTransform: 'uppercase',
    marginBottom: 6,
  },
  resultMessage: {
    color: '#17304e',
    fontSize: 15,
    lineHeight: 22,
    fontWeight: '700',
    marginBottom: 10,
  },
  resultLine: {
    color: '#476486',
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 4,
  },
});
