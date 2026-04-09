import { useState } from 'react';
import {
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { GuidedFaceCaptureModal } from '../components/GuidedFaceCaptureModal';
import { FACE_POSES } from '../constants/faceCapture';
import { registerStudent } from '../services/api';
import { FaceCapture } from '../types/faceCapture';

export function RegisterStudentScreen() {
  const [studentName, setStudentName] = useState('');
  const [faceCaptures, setFaceCaptures] = useState<Array<FaceCapture | null>>(
    Array(FACE_POSES.length).fill(null),
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isCaptureOpen, setIsCaptureOpen] = useState(false);

  const capturedCount = faceCaptures.filter(Boolean).length;
  const latestCapture = [...faceCaptures].reverse().find(Boolean) ?? null;

  function handleCapturedImage(capture: FaceCapture) {
    setFaceCaptures((current) =>
      current.map((item, index) =>
        FACE_POSES[index].id === capture.pose ? capture : item,
      ),
    );
  }

  async function handleSubmit() {
    if (!studentName.trim()) {
      Alert.alert('Jina linahitajika', 'Andika jina la mwanafunzi kwanza.');
      return;
    }

    if (capturedCount !== FACE_POSES.length) {
      Alert.alert(
        'Picha hazijakamilika',
        `Hakikisha umepiga picha ${FACE_POSES.length} za uso wa mwanafunzi.`,
      );
      return;
    }

    try {
      setIsSubmitting(true);
      const orderedUris = faceCaptures.map((item) => item?.uri ?? '');
      const response = await registerStudent(studentName.trim(), orderedUris);

      Alert.alert(
        'Usajili umefanikiwa',
        `${response.student.name} amehifadhiwa na picha ${response.student.face_images_count}.`,
      );
      setStudentName('');
      setFaceCaptures(Array(FACE_POSES.length).fill(null));
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Tatizo limetokea wakati wa kuhifadhi data.';
      Alert.alert('Imeshindikana', message);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.hero}>
        <Text style={styles.eyebrow}>Student Face Dataset</Text>
        <Text style={styles.title}>Sajili mwanafunzi na chukua picha 5 za uso</Text>
        <Text style={styles.description}>
          Dataset hii itatumika baadaye kufeed model ya face recognition kwa automatic attendance.
        </Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>Jina la mwanafunzi</Text>
        <TextInput
          value={studentName}
          onChangeText={setStudentName}
          placeholder="Mfano: Amina Juma"
          style={styles.input}
        />

        <View style={styles.progressRow}>
          <Text style={styles.sectionTitle}>Picha za uso</Text>
          <Text style={styles.counter}>
            {capturedCount}/{FACE_POSES.length}
          </Text>
        </View>

        <Text style={styles.poseGuide}>
          App itatumia box moja tu ya camera na itahifadhi picha zenyewe kwa order:
          mbele, kushoto, kulia, juu, kisha macho yaliyofumba.
        </Text>

        <Pressable onPress={() => setIsCaptureOpen(true)} style={styles.captureBox}>
          {latestCapture?.uri ? (
            <Image source={{ uri: latestCapture.uri }} style={styles.capturePreview} />
          ) : (
            <View style={styles.capturePlaceholder}>
              <Text style={styles.capturePlaceholderTitle}>Box moja ya camera</Text>
              <Text style={styles.capturePlaceholderText}>
                Bonyeza hapa kuanza au kuendelea na sequence ya picha zote.
              </Text>
            </View>
          )}
          <View style={styles.captureOverlay}>
            <Text style={styles.captureOverlayTitle}>
              {capturedCount === FACE_POSES.length
                ? 'Picha zote zimekamilika'
                : capturedCount === 0
                  ? 'Anza capture'
                  : 'Endelea na capture'}
            </Text>
            <Text style={styles.captureOverlayText}>
              {capturedCount === FACE_POSES.length
                ? 'Sequence imekamilika. Sasa unaweza kuhifadhi mwanafunzi.'
                : `Bado picha ${FACE_POSES.length - capturedCount} kuisha.`}
            </Text>
          </View>
        </Pressable>

        <View style={styles.progressList}>
          {FACE_POSES.map((pose, index) => (
            <View key={pose.id} style={styles.progressItem}>
              <Text style={styles.progressItemTitle}>{pose.title}</Text>
              <Text
                style={[
                  styles.progressItemStatus,
                  faceCaptures[index] && styles.progressItemStatusDone,
                ]}
              >
                {faceCaptures[index] ? 'Imekamilika' : 'Inasubiri'}
              </Text>
            </View>
          ))}
        </View>

        <Pressable
          onPress={handleSubmit}
          disabled={isSubmitting}
          style={[styles.button, isSubmitting && styles.buttonDisabled]}
        >
          <Text style={styles.buttonText}>
            {isSubmitting ? 'Inahifadhi...' : 'Hifadhi mwanafunzi'}
          </Text>
        </Pressable>
      </View>

      {isCaptureOpen ? (
        <GuidedFaceCaptureModal
          visible={isCaptureOpen}
          captures={faceCaptures}
          onClose={() => setIsCaptureOpen(false)}
          onCaptureSaved={handleCapturedImage}
          onSequenceCompleted={() => setIsCaptureOpen(false)}
        />
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: 20,
    paddingBottom: 40,
  },
  hero: {
    marginTop: 10,
    marginBottom: 20,
  },
  eyebrow: {
    color: '#2f5c9a',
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
  label: {
    fontSize: 15,
    color: '#17304e',
    fontWeight: '700',
    marginBottom: 10,
  },
  input: {
    borderWidth: 1,
    borderColor: '#d1dcec',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 14,
    fontSize: 16,
    marginBottom: 20,
    backgroundColor: '#f8fbff',
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  sectionTitle: {
    fontSize: 18,
    color: '#17304e',
    fontWeight: '800',
  },
  counter: {
    fontSize: 14,
    color: '#2f5c9a',
    fontWeight: '700',
  },
  poseGuide: {
    color: '#5a7190',
    fontSize: 13,
    lineHeight: 19,
    marginBottom: 16,
  },
  captureBox: {
    height: 280,
    borderRadius: 24,
    overflow: 'hidden',
    backgroundColor: '#e8f0fb',
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#d1dcec',
  },
  capturePreview: {
    width: '100%',
    height: '100%',
  },
  capturePlaceholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 22,
  },
  capturePlaceholderTitle: {
    fontSize: 22,
    color: '#15355d',
    fontWeight: '800',
    marginBottom: 10,
    textAlign: 'center',
  },
  capturePlaceholderText: {
    color: '#4f6884',
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
  captureOverlay: {
    position: 'absolute',
    left: 14,
    right: 14,
    bottom: 14,
    borderRadius: 18,
    backgroundColor: 'rgba(9, 17, 28, 0.74)',
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  captureOverlayTitle: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '800',
    marginBottom: 4,
  },
  captureOverlayText: {
    color: '#d5e2ef',
    fontSize: 13,
    lineHeight: 18,
  },
  progressList: {
    marginBottom: 10,
  },
  progressItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#edf2f8',
  },
  progressItemTitle: {
    color: '#17304e',
    fontSize: 14,
    fontWeight: '700',
  },
  progressItemStatus: {
    color: '#7a8da5',
    fontSize: 13,
    fontWeight: '700',
  },
  progressItemStatusDone: {
    color: '#1b8f57',
  },
  button: {
    borderRadius: 16,
    backgroundColor: '#1b65d6',
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 8,
  },
  buttonDisabled: {
    opacity: 0.7,
  },
  buttonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '800',
  },
});
