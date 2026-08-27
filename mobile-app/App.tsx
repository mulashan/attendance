import { StatusBar as ExpoStatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import {
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  SafeAreaView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { AttendanceRecognitionScreen } from './src/screens/AttendanceRecognitionScreen';
import { RecordedAttendanceScreen } from './src/screens/RecordedAttendanceScreen';
import { RegisterStudentScreen } from './src/screens/RegisterStudentScreen';
import { loginAppUser } from './src/services/api';
import { InstitutionOption, LoginSession } from './src/types';

const BRAND_LOGO = require('./assets/brand-logo.png');
const TOP_SAFE_PADDING = Platform.OS === 'android' ? (StatusBar.currentHeight ?? 0) + 12 : 8;

type AppTab = 'register' | 'attendance' | 'records';

function LaunchSplashScreen() {
  return (
    <SafeAreaView style={styles.splashContainer}>
      <ExpoStatusBar style="light" />
      <View style={styles.splashContent}>
        <Image source={BRAND_LOGO} style={styles.splashLogo} resizeMode="contain" />
        <Text style={styles.splashTitle}>Student Attendance</Text>
      </View>
    </SafeAreaView>
  );
}

function LoginScreen({ onLogin }: { onLogin: (session: LoginSession) => void }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isFormReady = username.trim().length > 0 && password.trim().length > 0;

  async function handleLogin() {
    if (!isFormReady) {
      Alert.alert('Taarifa hazijakamilika', 'Weka username na password kwanza.');
      return;
    }

    try {
      setIsSubmitting(true);
      const session = await loginAppUser(username, password);
      onLogin(session);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Login imeshindikana.';
      Alert.alert('Login imeshindikana', message);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <SafeAreaView style={styles.container}>
      <ExpoStatusBar style="light" />
      <KeyboardAvoidingView
        style={styles.authWrapper}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.authCard}>
          <Image source={BRAND_LOGO} style={styles.authLogo} resizeMode="contain" />
          <Text style={styles.authTitle}>Karibu</Text>
          <Text style={styles.authSubtitle}>
            Ingiza username na password kisha uingie kwenye mfumo wa attendance.
          </Text>

          <View style={styles.inputGroup}>
            <Text style={styles.inputLabel}>Username</Text>
            <TextInput
              value={username}
              onChangeText={setUsername}
              placeholder="Andika username"
              placeholderTextColor="rgba(255, 255, 255, 0.6)"
              autoCapitalize="none"
              style={styles.input}
            />
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.inputLabel}>Password</Text>
            <TextInput
              value={password}
              onChangeText={setPassword}
              placeholder="Andika password"
              placeholderTextColor="rgba(255, 255, 255, 0.6)"
              secureTextEntry
              style={styles.input}
            />
          </View>

          <Pressable
            onPress={() => void handleLogin()}
            disabled={!isFormReady || isSubmitting}
            style={[
              styles.loginButton,
              (!isFormReady || isSubmitting) && styles.loginButtonDisabled,
            ]}
          >
            <Text style={styles.loginButtonText}>{isSubmitting ? 'Inaingia...' : 'Login'}</Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('register');
  const [isShowingSplash, setIsShowingSplash] = useState(true);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [session, setSession] = useState<LoginSession | null>(null);

  useEffect(() => {
    const timeoutId = setTimeout(() => {
      setIsShowingSplash(false);
    }, 1400);

    return () => clearTimeout(timeoutId);
  }, []);

  if (isShowingSplash) {
    return <LaunchSplashScreen />;
  }

  if (!isLoggedIn) {
    return (
      <LoginScreen
        onLogin={(nextSession) => {
          setSession(nextSession);
          setActiveTab('register');
          setIsLoggedIn(true);
        }}
      />
    );
  }

  const lockedInstitution: InstitutionOption | null = session
    ? {
        id: session.db_id,
        name: session.school_name || 'Institution ya user',
      }
    : null;

  const userName = `${(session?.first_name ?? '').trim()} ${(session?.last_name ?? '').trim()}`.trim();

  return (
    <SafeAreaView style={styles.container}>
      <ExpoStatusBar style="light" />
      <View style={styles.sessionBar}>
        <View style={styles.sessionTextGroup}>
          <Text style={styles.sessionName}>{userName || 'User'}</Text>
          <Text style={styles.sessionSchool}>{lockedInstitution?.name ?? 'Institution'}</Text>
        </View>
        <Pressable
          onPress={() => {
            setIsLoggedIn(false);
            setSession(null);
            setActiveTab('register');
          }}
          style={styles.logoutButton}
        >
          <Text style={styles.logoutText}>Logout</Text>
        </Pressable>
      </View>

      <View style={styles.screenArea}>
        <View style={[styles.screenPane, activeTab !== 'register' && styles.screenPaneHidden]}>
          <RegisterStudentScreen lockedInstitution={lockedInstitution} />
        </View>
        <View style={[styles.screenPane, activeTab !== 'attendance' && styles.screenPaneHidden]}>
          <AttendanceRecognitionScreen
            lockedInstitution={lockedInstitution}
            isActive={activeTab === 'attendance'}
          />
        </View>
        <View style={[styles.screenPane, activeTab !== 'records' && styles.screenPaneHidden]}>
          <RecordedAttendanceScreen
            lockedInstitution={lockedInstitution}
            isActive={activeTab === 'records'}
          />
        </View>
      </View>

      <View style={styles.tabBar}>
        <Pressable
          onPress={() => setActiveTab('register')}
          style={[styles.tabButton, activeTab === 'register' && styles.tabButtonActive]}
        >
          <Text style={[styles.tabText, activeTab === 'register' && styles.tabTextActive]}>
            Sajili
          </Text>
        </Pressable>
        <Pressable
          onPress={() => setActiveTab('attendance')}
          style={[styles.tabButton, activeTab === 'attendance' && styles.tabButtonActive]}
        >
          <Text style={[styles.tabText, activeTab === 'attendance' && styles.tabTextActive]}>
            Scan
          </Text>
        </Pressable>
        <Pressable
          onPress={() => setActiveTab('records')}
          style={[styles.tabButton, activeTab === 'records' && styles.tabButtonActive]}
        >
          <Text style={[styles.tabText, activeTab === 'records' && styles.tabTextActive]}>
            Recorded
          </Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#17a2b8',
  },
  splashContainer: {
    flex: 1,
    backgroundColor: '#17a2b8',
  },
  splashContent: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  splashLogo: {
    width: 210,
    height: 210,
    marginBottom: 18,
  },
  splashTitle: {
    color: '#ffffff',
    fontSize: 28,
    fontWeight: '800',
  },
  authWrapper: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 22,
    paddingVertical: 24,
  },
  authCard: {
    borderRadius: 30,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.22)',
    paddingHorizontal: 22,
    paddingVertical: 26,
  },
  authLogo: {
    width: 120,
    height: 120,
    alignSelf: 'center',
    marginBottom: 14,
  },
  authTitle: {
    color: '#ffffff',
    fontSize: 30,
    fontWeight: '800',
    textAlign: 'center',
    marginBottom: 8,
  },
  authSubtitle: {
    color: 'rgba(255, 255, 255, 0.92)',
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
    marginBottom: 24,
  },
  inputGroup: {
    marginBottom: 16,
  },
  inputLabel: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 8,
  },
  input: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    backgroundColor: 'rgba(6, 61, 72, 0.22)',
    color: '#ffffff',
    fontSize: 16,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  loginButton: {
    marginTop: 8,
    borderRadius: 18,
    backgroundColor: '#ffffff',
    paddingVertical: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loginButtonDisabled: {
    opacity: 0.55,
  },
  loginButtonText: {
    color: '#0a6b7a',
    fontSize: 16,
    fontWeight: '800',
  },
  sessionBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingTop: TOP_SAFE_PADDING,
    paddingBottom: 8,
    backgroundColor: 'rgba(7, 70, 80, 0.32)',
  },
  sessionTextGroup: {
    flex: 1,
    paddingRight: 12,
  },
  sessionName: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '800',
  },
  sessionSchool: {
    color: 'rgba(255, 255, 255, 0.92)',
    fontSize: 12,
    marginTop: 2,
  },
  logoutButton: {
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  logoutText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '800',
  },
  screenArea: {
    flex: 1,
  },
  screenPane: {
    flex: 1,
  },
  screenPaneHidden: {
    display: 'none',
  },
  tabBar: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: Platform.OS === 'android' ? 12 : 8,
    gap: 8,
    backgroundColor: 'rgba(7, 70, 80, 0.92)',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
  },
  tabButton: {
    flex: 1,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabButtonActive: {
    backgroundColor: 'rgba(255, 255, 255, 0.24)',
  },
  tabText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '800',
    textAlign: 'center',
  },
  tabTextActive: {
    color: '#ffffff',
  },
});
