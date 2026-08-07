/**
 * Sync Settings Screen
 * Allows users to configure sync settings and manually trigger sync
 */

import React, { useEffect, useState } from 'react';
import {
  View,
  ScrollView,
  StyleSheet,
  Alert
} from 'react-native';
import {
  Text,
  Switch,
  Button,
  Card,
  List,
  Divider,
  RadioButton,
  ActivityIndicator
} from 'react-native-paper';
import { offlineSyncManager } from '../services/offlineSyncManager';
import { SyncStatusIndicator } from '../components/SyncStatusIndicator';

export const SyncSettingsScreen: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [config, setConfig] = useState({
    autoSync: true,
    syncInterval: 5,
    conflictResolution: 'server_wins' as 'server_wins' | 'client_wins' | 'manual',
    batchSize: 20,
    maxRetries: 3
  });
  const [stats, setStats] = useState({
    lastSync: null as string | null,
    pendingItems: 0,
    failedItems: 0,
    conflictItems: 0,
    totalSynced: 0
  });

  useEffect(() => {
    loadConfig();
    loadStats();
  }, []);

  const loadConfig = async () => {
    try {
      const syncConfig = await offlineSyncManager.getConfig();
      setConfig(syncConfig);
    } catch (error) {
      console.error('Failed to load config:', error);
    } finally {
      setLoading(false);
    }
  };

  const loadStats = async () => {
    try {
      const syncStats = await offlineSyncManager.getSyncStats();
      setStats(syncStats);
    } catch (error) {
      console.error('Failed to load stats:', error);
    }
  };

  const handleManualSync = async () => {
    try {
      setSyncing(true);
      await offlineSyncManager.manualSync();
      await loadStats();
      Alert.alert('Success', 'Sync completed successfully');
    } catch (error) {
      Alert.alert(
        'Sync Failed',
        error instanceof Error ? error.message : 'Unknown error occurred'
      );
    } finally {
      setSyncing(false);
    }
  };

  const handleConfigChange = async (key: string, value: any) => {
    const newConfig = { ...config, [key]: value };
    setConfig(newConfig);
    
    try {
      await offlineSyncManager.updateConfig({ [key]: value });
    } catch (error) {
      console.error('Failed to update config:', error);
      Alert.alert('Error', 'Failed to update settings');
    }
  };

  const handleClearSyncData = () => {
    Alert.alert(
      'Clear Sync Data',
      'This will clear all pending sync items and conflicts. Are you sure?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear',
          style: 'destructive',
          onPress: async () => {
            try {
              await offlineSyncManager.clearSyncData();
              await loadStats();
              Alert.alert('Success', 'Sync data cleared');
            } catch (error) {
              Alert.alert('Error', 'Failed to clear sync data');
            }
          }
        }
      ]
    );
  };

  const formatDate = (dateStr: string | null): string => {
    if (!dateStr) return 'Never';
    const date = new Date(dateStr);
    return date.toLocaleString();
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  return (
    <ScrollView style={styles.container}>
      {/* Sync Status */}
      <Card style={styles.card}>
        <Card.Title title="Sync Status" />
        <Card.Content>
          <SyncStatusIndicator showDetails />
          
          <View style={styles.statsContainer}>
            <View style={styles.statItem}>
              <Text style={styles.statLabel}>Last Sync</Text>
              <Text style={styles.statValue}>{formatDate(stats.lastSync)}</Text>
            </View>
            
            <View style={styles.statItem}>
              <Text style={styles.statLabel}>Total Synced</Text>
              <Text style={styles.statValue}>{stats.totalSynced}</Text>
            </View>
            
            <View style={styles.statItem}>
              <Text style={styles.statLabel}>Pending</Text>
              <Text style={[styles.statValue, stats.pendingItems > 0 && styles.warningText]}>
                {stats.pendingItems}
              </Text>
            </View>
            
            <View style={styles.statItem}>
              <Text style={styles.statLabel}>Failed</Text>
              <Text style={[styles.statValue, stats.failedItems > 0 && styles.errorText]}>
                {stats.failedItems}
              </Text>
            </View>
            
            <View style={styles.statItem}>
              <Text style={styles.statLabel}>Conflicts</Text>
              <Text style={[styles.statValue, stats.conflictItems > 0 && styles.errorText]}>
                {stats.conflictItems}
              </Text>
            </View>
          </View>
          
          <Button
            mode="contained"
            onPress={handleManualSync}
            loading={syncing}
            disabled={syncing}
            style={styles.syncButton}
          >
            Sync Now
          </Button>
        </Card.Content>
      </Card>

      {/* Auto Sync Settings */}
      <Card style={styles.card}>
        <Card.Title title="Auto Sync" />
        <Card.Content>
          <List.Item
            title="Enable Auto Sync"
            description="Automatically sync when online"
            right={() => (
              <Switch
                value={config.autoSync}
                onValueChange={value => handleConfigChange('autoSync', value)}
              />
            )}
          />
          
          {config.autoSync && (
            <>
              <Divider />
              <List.Item
                title="Sync Interval"
                description={`Sync every ${config.syncInterval} minutes`}
              />
              <View style={styles.intervalButtons}>
                {[1, 5, 15, 30, 60].map(interval => (
                  <Button
                    key={interval}
                    mode={config.syncInterval === interval ? 'contained' : 'outlined'}
                    onPress={() => handleConfigChange('syncInterval', interval)}
                    style={styles.intervalButton}
                  >
                    {interval}m
                  </Button>
                ))}
              </View>
            </>
          )}
        </Card.Content>
      </Card>

      {/* Conflict Resolution */}
      <Card style={styles.card}>
        <Card.Title title="Conflict Resolution" />
        <Card.Content>
          <Text style={styles.sectionDescription}>
            Choose how to handle conflicts between local and server data
          </Text>
          
          <RadioButton.Group
            onValueChange={value => handleConfigChange('conflictResolution', value)}
            value={config.conflictResolution}
          >
            <RadioButton.Item
              label="Server Wins"
              value="server_wins"
              description="Always use server data"
            />
            <RadioButton.Item
              label="Client Wins"
              value="client_wins"
              description="Always use local data"
            />
            <RadioButton.Item
              label="Manual Resolution"
              value="manual"
              description="Review conflicts manually"
            />
          </RadioButton.Group>
        </Card.Content>
      </Card>

      {/* Advanced Settings */}
      <Card style={styles.card}>
        <Card.Title title="Advanced" />
        <Card.Content>
          <List.Item
            title="Batch Size"
            description={`Sync ${config.batchSize} items at a time`}
            right={() => <Text>{config.batchSize}</Text>}
          />
          
          <Divider />
          
          <List.Item
            title="Max Retries"
            description={`Retry failed syncs ${config.maxRetries} times`}
            right={() => <Text>{config.maxRetries}</Text>}
          />
          
          <Divider />
          
          <Button
            mode="outlined"
            onPress={handleClearSyncData}
            style={styles.clearButton}
            textColor="#F44336"
          >
            Clear Sync Data
          </Button>
        </Card.Content>
      </Card>

      <View style={styles.bottomSpacing} />
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F5F5'
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center'
  },
  card: {
    margin: 16,
    marginBottom: 0
  },
  statsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: 16,
    marginBottom: 16
  },
  statItem: {
    width: '33.33%',
    alignItems: 'center',
    marginBottom: 12
  },
  statLabel: {
    fontSize: 12,
    color: '#757575',
    marginBottom: 4
  },
  statValue: {
    fontSize: 18,
    fontWeight: '600',
    color: '#212121'
  },
  warningText: {
    color: '#FF9800'
  },
  errorText: {
    color: '#F44336'
  },
  syncButton: {
    marginTop: 8
  },
  sectionDescription: {
    fontSize: 14,
    color: '#757575',
    marginBottom: 12
  },
  intervalButtons: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 8,
    paddingHorizontal: 16
  },
  intervalButton: {
    flex: 1,
    marginHorizontal: 4
  },
  clearButton: {
    marginTop: 16
  },
  bottomSpacing: {
    height: 32
  }
});
