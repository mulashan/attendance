import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { Pressable, SafeAreaView, StyleSheet, Text, View } from 'react-native';
import { AttendanceRecognitionScreen } from './src/screens/AttendanceRecognitionScreen';
import { RegisterStudentScreen } from './src/screens/RegisterStudentScreen';

export default function App() {
  const [activeTab, setActiveTab] = useState<'register' | 'attendance'>('register');

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="dark" />
      <View style={styles.tabBar}>
        <Pressable
          onPress={() => setActiveTab('register')}
          style={[styles.tabButton, activeTab === 'register' && styles.tabButtonActive]}
        >
          <Text style={[styles.tabText, activeTab === 'register' && styles.tabTextActive]}>
            Sajili mwanafunzi
          </Text>
        </Pressable>
        <Pressable
          onPress={() => setActiveTab('attendance')}
          style={[styles.tabButton, activeTab === 'attendance' && styles.tabButtonActive]}
        >
          <Text style={[styles.tabText, activeTab === 'attendance' && styles.tabTextActive]}>
            Attendance scan
          </Text>
        </Pressable>
      </View>

      <View style={styles.screenArea}>
        {activeTab === 'register' ? <RegisterStudentScreen /> : <AttendanceRecognitionScreen />}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f7fb',
  },
  tabBar: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 4,
    gap: 10,
  },
  tabButton: {
    flex: 1,
    borderRadius: 999,
    backgroundColor: '#e7edf6',
    paddingVertical: 12,
    alignItems: 'center',
  },
  tabButtonActive: {
    backgroundColor: '#173f73',
  },
  tabText: {
    color: '#5d7391',
    fontSize: 14,
    fontWeight: '800',
  },
  tabTextActive: {
    color: '#ffffff',
  },
  screenArea: {
    flex: 1,
  },
});
