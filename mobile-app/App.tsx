/**
 * Main App Component
 * Entry point for the ERP Mobile App
 */

import React, { useEffect, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, View, StyleSheet } from 'react-native';
import { PaperProvider } from 'react-native-paper';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { database } from './src/database/database';
import { syncService } from './src/services/syncService';

export default function App() {
  const [isReady, setIsReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    initializeApp();
  }, []);

  const initializeApp = async () => {
    try {
      // Initialize database
      await database.initialize();
      console.log('Database initialized');

      // Check if master data needs to be downloaded
      const syncStatus = await syncService.getSyncStatus();
      if (!syncStatus.lastMasterDataSync) {
        console.log('First time setup - downloading master data...');
        // In production, this would download from server
        // For now, we'll skip this step
      }

      setIsReady(true);
    } catch (err) {
      console.error('Failed to initialize app:', err);
      setError(err instanceof Error ? err.message : 'Unknown error');
    }
  };

  if (error) {
    return (
      <View style={styles.container}>
        <StatusBar style="auto" />
        {/* Error screen would go here */}
      </View>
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
        <View style={styles.container}>
          <StatusBar style="auto" />
          {/* Navigation and screens will be added in subsequent tasks */}
        </View>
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
  },
});
