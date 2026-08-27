import { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { GuidedFaceCaptureModal } from '../components/GuidedFaceCaptureModal';
import { OptionPickerField } from '../components/OptionPickerField';
import { FACE_POSES } from '../constants/faceCapture';
import {
  fetchClassStudents,
  fetchInstitutionClasses,
  fetchInstitutions,
  registerStudent,
} from '../services/api';
import { FaceCapture } from '../types/faceCapture';
import { ClassOption, InstitutionOption, StudentOption } from '../types';

type RegisterStudentScreenProps = {
  lockedInstitution?: InstitutionOption | null;
};

export function RegisterStudentScreen({ lockedInstitution = null }: RegisterStudentScreenProps) {
  const classesCacheRef = useRef<Map<number, ClassOption[]>>(new Map());
  const studentsCacheRef = useRef<Map<string, StudentOption[]>>(new Map());
  const [institutions, setInstitutions] = useState<InstitutionOption[]>([]);
  const [classes, setClasses] = useState<ClassOption[]>([]);
  const [students, setStudents] = useState<StudentOption[]>([]);
  const [selectedInstitution, setSelectedInstitution] = useState<InstitutionOption | null>(null);
  const [selectedClass, setSelectedClass] = useState<ClassOption | null>(null);
  const [selectedStudent, setSelectedStudent] = useState<StudentOption | null>(null);
  const [institutionsError, setInstitutionsError] = useState<string | null>(null);
  const [isInstitutionPickerOpen, setIsInstitutionPickerOpen] = useState(false);
  const [isClassPickerOpen, setIsClassPickerOpen] = useState(false);
  const [isStudentPickerOpen, setIsStudentPickerOpen] = useState(false);
  const [isLoadingInstitutions, setIsLoadingInstitutions] = useState(true);
  const [isLoadingClasses, setIsLoadingClasses] = useState(false);
  const [isLoadingStudents, setIsLoadingStudents] = useState(false);
  const [faceCaptures, setFaceCaptures] = useState<Array<FaceCapture | null>>(
    Array(FACE_POSES.length).fill(null),
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isCaptureOpen, setIsCaptureOpen] = useState(false);

  const capturedCount = faceCaptures.filter(Boolean).length;
  const latestCapture = [...faceCaptures].reverse().find(Boolean) ?? null;

  useEffect(() => {
    void loadInstitutions();
  }, []);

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

    void handleInstitutionSelect(institutionToUse);
  }, [institutions, lockedInstitution]);

  async function handleInstitutionSelect(institution: InstitutionOption) {
    setSelectedInstitution(institution);
    setSelectedClass(null);
    setSelectedStudent(null);
    setClasses([]);
    setStudents([]);
    setFaceCaptures(Array(FACE_POSES.length).fill(null));

    const cachedClasses = classesCacheRef.current.get(institution.id);
    if (cachedClasses) {
      setClasses(cachedClasses);
      return;
    }

    try {
      setIsLoadingClasses(true);
      const response = await fetchInstitutionClasses(institution.id);
      setClasses(response.classes);
      classesCacheRef.current.set(institution.id, response.classes);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Imeshindikana kupata classes.';
      Alert.alert('Classes hazijapatikana', message);
    } finally {
      setIsLoadingClasses(false);
    }
  }

  async function handleClassSelect(classItem: ClassOption) {
    if (!selectedInstitution) {
      Alert.alert('Institution kwanza', 'Chagua institution kabla ya kuchagua class.');
      return;
    }

    setSelectedClass(classItem);
    setSelectedStudent(null);
    setStudents([]);
    setFaceCaptures(Array(FACE_POSES.length).fill(null));

    const cacheKey = `${selectedInstitution.id}:${classItem.id}`;
    const cachedStudents = studentsCacheRef.current.get(cacheKey);
    if (cachedStudents) {
      setStudents(cachedStudents);
      return;
    }

    try {
      setIsLoadingStudents(true);
      const response = await fetchClassStudents(selectedInstitution.id, classItem.id);
      setStudents(response.students);
      studentsCacheRef.current.set(cacheKey, response.students);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Imeshindikana kupata wanafunzi.';
      Alert.alert('Wanafunzi hawajapatikana', message);
    } finally {
      setIsLoadingStudents(false);
    }
  }

  function handleStudentSelect(student: StudentOption) {
    setSelectedStudent(student);
    setFaceCaptures(Array(FACE_POSES.length).fill(null));
  }

  function handleCapturedImage(capture: FaceCapture) {
    setFaceCaptures((current) =>
      current.map((item, index) =>
        FACE_POSES[index].id === capture.pose ? capture : item,
      ),
    );
  }

  async function handleSubmit() {
    if (!selectedInstitution) {
      Alert.alert('Institution inahitajika', 'Chagua institution kwanza.');
      return;
    }

    if (!selectedStudent) {
      Alert.alert('Mwanafunzi anahitajika', 'Chagua mwanafunzi wa institution hiyo kwanza.');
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
      const response = await registerStudent(
        selectedInstitution.id,
        selectedClass?.id ?? null,
        selectedStudent,
        orderedUris,
      );

      Alert.alert(
        'Usajili umefanikiwa',
        `${response.student.name} wa ${response.student.institution_name} amehifadhiwa na picha ${response.student.face_images_count}.`,
      );
      setSelectedStudent(null);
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
        <Text style={styles.title}>Chagua institution, class, mwanafunzi, kisha piga picha 5</Text>
        <Text style={styles.description}>
          Kila save sasa itahifadhiwa chini ya institution husika, ili data za shule zisitanganyike.
        </Text>
      </View>

      <View style={styles.card}>
        <OptionPickerField
          label="Institution"
          placeholder={lockedInstitution ? lockedInstitution.name : 'Chagua institution'}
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
          onSelect={handleInstitutionSelect}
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

        <OptionPickerField
          label="Class"
          placeholder={
            selectedInstitution ? 'Chagua class ya institution hiyo' : 'Chagua institution kwanza'
          }
          value={selectedClass}
          options={classes}
          visible={isClassPickerOpen}
          loading={isLoadingClasses}
          disabled={!selectedInstitution}
          emptyMessage="Hakuna class iliyopatikana kwa institution hii."
          onOpen={() => {
            if (!selectedInstitution) {
              Alert.alert('Institution kwanza', 'Chagua institution kabla ya kuchagua class.');
              return;
            }
            setIsClassPickerOpen(true);
          }}
          onClose={() => setIsClassPickerOpen(false)}
          onSelect={handleClassSelect}
        />

        <OptionPickerField
          label="Mwanafunzi"
          placeholder={
            selectedClass ? 'Chagua mwanafunzi wa class hiyo' : 'Chagua class kwanza'
          }
          value={selectedStudent}
          options={students}
          visible={isStudentPickerOpen}
          loading={isLoadingStudents}
          disabled={!selectedClass}
          emptyMessage="Hakuna mwanafunzi wa class hii kwa sasa."
          onOpen={() => {
            if (!selectedClass) {
              Alert.alert('Class kwanza', 'Chagua class kabla ya kuchagua mwanafunzi.');
              return;
            }
            setIsStudentPickerOpen(true);
          }}
          onClose={() => setIsStudentPickerOpen(false)}
          onSelect={handleStudentSelect}
        />

        <View style={styles.progressRow}>
          <Text style={styles.sectionTitle}>Picha za uso</Text>
          <Text style={styles.counter}>
            {capturedCount}/{FACE_POSES.length}
          </Text>
        </View>

        <Text style={styles.poseGuide}>
          Sequence ya capture itakuwa: mbele, kushoto, kulia, juu, kisha macho yaliyofumba.
          Ukibadili institution, class, au mwanafunzi, capture za awali zitaondolewa ili tusichanganye data.
        </Text>

        <Pressable
          onPress={() => {
            if (!selectedInstitution || !selectedStudent) {
              Alert.alert(
                'Chagua data kwanza',
                'Chagua institution na mwanafunzi kabla ya kufungua camera.',
              );
              return;
            }
            setIsCaptureOpen(true);
          }}
          style={[
            styles.captureBox,
            (!selectedInstitution || !selectedStudent) && styles.captureBoxDisabled,
          ]}
        >
          {latestCapture?.uri ? (
            <Image source={{ uri: latestCapture.uri }} style={styles.capturePreview} />
          ) : (
            <View style={styles.capturePlaceholder}>
              <Text style={styles.capturePlaceholderTitle}>Box moja ya camera</Text>
              <Text style={styles.capturePlaceholderText}>
                {selectedInstitution && selectedStudent
                  ? 'Bonyeza hapa kuanza au kuendelea na sequence ya picha zote.'
                  : 'Chagua institution na mwanafunzi kwanza.'}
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
    fontSize: 24,
    lineHeight: 32,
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
  label: {
    fontSize: 15,
    color: '#ffffff',
    fontWeight: '700',
    marginBottom: 10,
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  sectionTitle: {
    fontSize: 18,
    color: '#ffffff',
    fontWeight: '800',
  },
  counter: {
    fontSize: 14,
    color: '#ffffff',
    fontWeight: '700',
  },
  poseGuide: {
    color: '#ffffff',
    fontSize: 13,
    lineHeight: 19,
    marginBottom: 16,
  },
  captureBox: {
    height: 280,
    borderRadius: 24,
    overflow: 'hidden',
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    marginBottom: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.28)',
  },
  captureBoxDisabled: {
    opacity: 0.72,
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
    color: '#ffffff',
    fontWeight: '800',
    marginBottom: 10,
    textAlign: 'center',
  },
  capturePlaceholderText: {
    color: '#ffffff',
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
    borderBottomColor: 'rgba(255, 255, 255, 0.18)',
  },
  progressItemTitle: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
  },
  progressItemStatus: {
    color: 'rgba(255, 255, 255, 0.82)',
    fontSize: 13,
    fontWeight: '700',
  },
  progressItemStatusDone: {
    color: '#ffffff',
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
