import React, { useState, useEffect } from 'react';
import {
  View,
  StyleSheet,
  ScrollView,
  Alert,
  Linking,
  Platform,
} from 'react-native';
import {
  Text,
  Card,
  Button,
  ActivityIndicator,
  Chip,
  IconButton,
  TextInput,
  Divider,
} from 'react-native-paper';
import { database } from '../database/database';
import { syncService } from '../services/syncService';

interface Visit {
  id: string;
  customer_id: string;
  customer_name: string;
  customer_address: string;
  check_in_time: string;
  check_in_latitude: number;
  check_in_longitude: number;
  check_out_time: string | null;
  check_out_latitude: number | null;
  check_out_longitude: number | null;
  status: 'checked_in' | 'checked_out';
  notes: string | null;
  sync_status: 'draft' | 'pending_sync' | 'synced' | 'failed';
}

export default function VisitDetailScreen({ route, navigation }: any) {
  const { visitId } = route.params;
  
  const [visit, setVisit] = useState<Visit | null>(null);
  const [loading, setLoading] = useState(true);
  const [notes, setNotes] = useState('');
  const [savingNotes, setSavingNotes] = useState(false);

  useEffect(() => {
    loadVisit();
  }, [visitId]);

  const loadVisit = async () => {
    try {
      setLoading(true);
      const db = await database.getDatabase();
      
      const result = await db.getAllAsync<Visit>(
        `SELECT 
          v.*,
          c.name as customer_name,
          c.address as customer_address
         FROM visits v
         LEFT JOIN customers c ON v.customer_id = c.id
         WHERE v.id = ?`,
        [visitId]
      );

      if (result.length > 0) {
        const visitData = result[0];
        setVisit(visitData);
        setNotes(visitData.notes || '');
      }
    } catch (error) {
      console.error('Error loading visit:', error);
      Alert.alert('Error', 'Failed to load visit details');
    } finally {
      setLoading(false);
    }
  };

  const calculateDuration = (): string => {
    if (!visit || !visit.check_out_time) return 'In progress';

    const start = new Date(visit.check_in_time);
    const end = new Date(visit.check_out_time);
    const durationMs = end.getTime() - start.getTime();
    const minutes = Math.floor(durationMs / 60000);
    const hours = Math.floor(minutes / 60);
    const remainingMinutes = minutes % 60;

    if (hours > 0) {
      return `${hours} hour${hours > 1 ? 's' : ''} ${remainingMinutes} minute${remainingMinutes !== 1 ? 's' : ''}`;
    }
    return `${minutes} minute${minutes !== 1 ? 's' : ''}`;
  };

  const openInMaps = (latitude: number, longitude: number, label: string) => {
    const scheme = Platform.select({
      ios: 'maps:0,0?q=',
      android: 'geo:0,0?q=',
    });
    const latLng = `${latitude},${longitude}`;
    const url = Platform.select({
      ios: `${scheme}${label}@${latLng}`,
      android: `${scheme}${latLng}(${label})`,
    });

    if (url) {
      Linking.openURL(url);
    }
  };

  const saveNotes = async () => {
    if (!visit) return;

    try {
      setSavingNotes(true);
      const db = await database.getDatabase();
      const now = new Date().toISOString();

      await db.runAsync(
        'UPDATE visits SET notes = ?, updated_at = ? WHERE id = ?',
        [notes, now, visit.id]
      );

      // Add to sync queue
      await syncService.addToSyncQueue('visit', visit.id, 'update', {
        notes,
      });

      Alert.alert('Success', 'Notes saved successfully');
      await loadVisit();
    } catch (error) {
      console.error('Error saving notes:', error);
      Alert.alert('Error', 'Failed to save notes');
    } finally {
      setSavingNotes(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" />
        <Text style={styles.loadingText}>Loading visit details...</Text>
      </View>
    );
  }

  if (!visit) {
    return (
      <View style={styles.centerContainer}>
        <Text>Visit not found</Text>
        <Button mode="contained" onPress={() => navigation.goBack()}>
          Go Back
        </Button>
      </View>
    );
  }

  return (
    <ScrollView style={styles.container}>
      <Card style={styles.card}>
        <Card.Title
          title={visit.customer_name}
          subtitle={visit.customer_address}
          left={(props) => <IconButton {...props} icon="account" />}
          right={(props) => (
            <Chip
              icon={visit.status === 'checked_in' ? 'clock-check' : 'check-circle'}
              style={[
                styles.statusChip,
                visit.status === 'checked_in' ? styles.activeChip : styles.completedChip,
              ]}
            >
              {visit.status === 'checked_in' ? 'Active' : 'Completed'}
            </Chip>
          )}
        />
      </Card>

      <Card style={styles.card}>
        <Card.Title
          title="Visit Duration"
          left={(props) => <IconButton {...props} icon="clock-outline" />}
        />
        <Card.Content>
          <Text variant="titleLarge">{calculateDuration()}</Text>
        </Card.Content>
      </Card>

      <Card style={styles.card}>
        <Card.Title
          title="Check-In Details"
          left={(props) => <IconButton {...props} icon="login" />}
        />
        <Card.Content>
          <Text variant="bodyMedium" style={styles.label}>
            Time:
          </Text>
          <Text variant="bodyLarge" style={styles.value}>
            {new Date(visit.check_in_time).toLocaleString()}
          </Text>

          <Text variant="bodyMedium" style={[styles.label, styles.topMargin]}>
            Location:
          </Text>
          <Text variant="bodyMedium" style={styles.coordinates}>
            {visit.check_in_latitude.toFixed(6)}, {visit.check_in_longitude.toFixed(6)}
          </Text>
        </Card.Content>
        <Card.Actions>
          <Button
            mode="outlined"
            icon="map"
            onPress={() =>
              openInMaps(
                visit.check_in_latitude,
                visit.check_in_longitude,
                'Check-in Location'
              )
            }
          >
            Open in Maps
          </Button>
        </Card.Actions>
      </Card>

      {visit.check_out_time && (
        <Card style={styles.card}>
          <Card.Title
            title="Check-Out Details"
            left={(props) => <IconButton {...props} icon="logout" />}
          />
          <Card.Content>
            <Text variant="bodyMedium" style={styles.label}>
              Time:
            </Text>
            <Text variant="bodyLarge" style={styles.value}>
              {new Date(visit.check_out_time).toLocaleString()}
            </Text>

            {visit.check_out_latitude && visit.check_out_longitude && (
              <>
                <Text variant="bodyMedium" style={[styles.label, styles.topMargin]}>
                  Location:
                </Text>
                <Text variant="bodyMedium" style={styles.coordinates}>
                  {visit.check_out_latitude.toFixed(6)}, {visit.check_out_longitude.toFixed(6)}
                </Text>
              </>
            )}
          </Card.Content>
          {visit.check_out_latitude && visit.check_out_longitude && (
            <Card.Actions>
              <Button
                mode="outlined"
                icon="map"
                onPress={() =>
                  openInMaps(
                    visit.check_out_latitude!,
                    visit.check_out_longitude!,
                    'Check-out Location'
                  )
                }
              >
                Open in Maps
              </Button>
            </Card.Actions>
          )}
        </Card>
      )}

      <Card style={styles.card}>
        <Card.Title
          title="Visit Notes"
          left={(props) => <IconButton {...props} icon="note-text" />}
        />
        <Card.Content>
          <TextInput
            mode="outlined"
            label="Add notes about this visit"
            value={notes}
            onChangeText={setNotes}
            multiline
            numberOfLines={4}
            placeholder="Enter visit notes, observations, or follow-up actions..."
          />
        </Card.Content>
        <Card.Actions>
          <Button
            mode="contained"
            onPress={saveNotes}
            loading={savingNotes}
            disabled={savingNotes || notes === (visit.notes || '')}
            icon="content-save"
          >
            Save Notes
          </Button>
        </Card.Actions>
      </Card>

      <Card style={styles.card}>
        <Card.Title
          title="Sync Status"
          left={(props) => <IconButton {...props} icon="cloud-sync" />}
        />
        <Card.Content>
          <View style={styles.syncContainer}>
            <Chip
              icon={
                visit.sync_status === 'synced'
                  ? 'cloud-check'
                  : visit.sync_status === 'pending_sync'
                  ? 'cloud-upload'
                  : visit.sync_status === 'failed'
                  ? 'cloud-alert'
                  : 'cloud-outline'
              }
              style={[
                styles.syncChip,
                visit.sync_status === 'synced' && styles.syncedChip,
                visit.sync_status === 'pending_sync' && styles.pendingChip,
                visit.sync_status === 'failed' && styles.failedChip,
              ]}
            >
              {visit.sync_status === 'synced'
                ? 'Synced'
                : visit.sync_status === 'pending_sync'
                ? 'Pending Sync'
                : visit.sync_status === 'failed'
                ? 'Sync Failed'
                : 'Draft'}
            </Chip>
          </View>
        </Card.Content>
      </Card>

      <View style={styles.bottomSpacing} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  loadingText: {
    marginTop: 10,
  },
  card: {
    margin: 10,
    elevation: 2,
  },
  statusChip: {
    marginRight: 10,
  },
  activeChip: {
    backgroundColor: '#4CAF50',
  },
  completedChip: {
    backgroundColor: '#2196F3',
  },
  label: {
    fontWeight: 'bold',
    marginTop: 5,
  },
  value: {
    marginTop: 2,
  },
  topMargin: {
    marginTop: 15,
  },
  coordinates: {
    marginTop: 2,
    color: '#666',
  },
  syncContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
  },
  syncChip: {
    minWidth: 150,
  },
  syncedChip: {
    backgroundColor: '#4CAF50',
  },
  pendingChip: {
    backgroundColor: '#FF9800',
  },
  failedChip: {
    backgroundColor: '#F44336',
  },
  bottomSpacing: {
    height: 20,
  },
});
