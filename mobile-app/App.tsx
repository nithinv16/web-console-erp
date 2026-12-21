/**
 * Main App Component
 * Entry point for the ERP Mobile App
 *
 * Startup: validate the API configuration, open the local database, then show either
 * the phone-OTP LoginScreen or the main navigator depending on the stored session.
 * A sign-out (explicit, or a failed token refresh) switches back to the login screen.
 */
import React, { useEffect, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, View, StyleSheet } from 'react-native';
import { PaperProvider, Text } from 'react-native-paper';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { database } from './src/database/database';
import { apiClient } from './src/services/apiClient';
import AppNavigator from './src/navigation/AppNavigator';
import LoginScreen from './src/screens/LoginScreen';

export default function App() {
  const [isReady, setIsReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    initializeApp();
    return apiClient.onAuthChange(setSignedIn);
  }, []);

  const initializeApp = async () => {
    try {
      // A release build without a configured backend must not start half-working.
      if (apiClient.configError) {
        setError(apiClient.configError);
        return;
      }

      // Initialize database
      await database.initialize();
      console.log('Database initialized');

      setSignedIn(await apiClient.isAuthenticated());
      setIsReady(true);
    } catch (err) {
      console.error('Failed to initialize app:', err);
      setError(err instanceof Error ? err.message : 'Unknown error');
    }
  };

  if (error) {
    return (
      <SafeAreaProvider>
        <PaperProvider>
          <View style={styles.container}>
            <StatusBar style="auto" />
            <Text variant="titleMedium" style={styles.errorTitle}>
              The app could not start
            </Text>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        </PaperProvider>
      </SafeAreaProvider>
    );
  }

  if (!isReady) {
    return (
      <View style={styles.container}>
        <ActivityIndicator size="large" color="#0000ff" />
        <StatusBar style="auto" />
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      <PaperProvider>
        <StatusBar style="auto" />
        {signedIn ? <AppNavigator /> : <LoginScreen onSignedIn={() => setSignedIn(true)} />}
      </PaperProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  errorTitle: {
    marginBottom: 8,
  },
  errorText: {
    textAlign: 'center',
    color: '#b00020',
  },
});
