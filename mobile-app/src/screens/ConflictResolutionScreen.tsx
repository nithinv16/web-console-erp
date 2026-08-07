/**
 * Conflict Resolution Screen
 * Allows users to manually resolve sync conflicts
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
  Card,
  Button,
  Chip,
  ActivityIndicator,
  Divider
} from 'react-native-paper';
import { offlineSyncManager } from '../services/offlineSyncManager';

interface ConflictItem {
  id: string;
  entityType: string;
  entityId: string;
  localData: any;
  serverData: any;
  conflictType: 'update' | 'delete';
  timestamp: Date;
}

export const ConflictResolutionScreen: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [conflicts, setConflicts] = useState<ConflictItem[]>([]);
  const [selectedConflict, setSelectedConflict] = useState<ConflictItem | null>(null);
  const [resolving, setResolving] = useState(false);

  useEffect(() => {
    loadConflicts();
  }, []);

  const loadConflicts = async () => {
    try {
      setLoading(true);
      const pendingConflicts = await offlineSyncManager.getPendingConflicts();
      setConflicts(pendingConflicts);
    } catch (error) {
      console.error('Failed to load conflicts:', error);
      Alert.alert('Error', 'Failed to load conflicts');
    } finally {
      setLoading(false);
    }
  };

  const handleResolve = async (
    conflictId: string,
    resolution: 'use_local' | 'use_server' | 'merge',
    mergedData?: any
  ) => {
    try {
      setResolving(true);
      await offlineSyncManager.resolveConflictManually(conflictId, resolution, mergedData);
      await loadConflicts();
      setSelectedConflict(null);
      Alert.alert('Success', 'Conflict resolved successfully');
    } catch (error) {
      Alert.alert(
        'Error',
        error instanceof Error ? error.message : 'Failed to resolve conflict'
      );
    } finally {
      setResolving(false);
    }
  };

  const renderConflictDetails = (conflict: ConflictItem) => {
    const { localData, serverData, entityType } = conflict;

    if (entityType === 'order') {
      return (
        <View>
          <Text style={styles.sectionTitle}>Order Details</Text>
          
          <View style={styles.comparisonContainer}>
            <View style={styles.comparisonColumn}>
              <Text style={styles.columnTitle}>Local Version</Text>
              <Text style={styles.detailText}>
                Customer: {localData.customer_name || 'N/A'}
              </Text>
              <Text style={styles.detailText}>
                Amount: ₹{localData.total_amount?.toFixed(2) || '0.00'}
              </Text>
              <Text style={styles.detailText}>
                Status: {localData.status || 'N/A'}
              </Text>
              <Text style={styles.detailText}>
                Updated: {new Date(localData.updated_at).toLocaleString()}
              </Text>
            </View>
            
            <View style={styles.comparisonColumn}>
              <Text style={styles.columnTitle}>Server Version</Text>
              <Text style={styles.detailText}>
                Customer: {serverData.customer_name || 'N/A'}
              </Text>
              <Text style={styles.detailText}>
                Amount: ₹{serverData.total_amount?.toFixed(2) || '0.00'}
              </Text>
              <Text style={styles.detailText}>
                Status: {serverData.status || 'N/A'}
              </Text>
              <Text style={styles.detailText}>
                Updated: {new Date(serverData.updated_at).toLocaleString()}
              </Text>
            </View>
          </View>
        </View>
      );
    }

    // Generic display for other entity types
    return (
      <View>
        <Text style={styles.sectionTitle}>Conflict Details</Text>
        <View style={styles.comparisonContainer}>
          <View style={styles.comparisonColumn}>
            <Text style={styles.columnTitle}>Local Version</Text>
            <Text style={styles.jsonText}>{JSON.stringify(localData, null, 2)}</Text>
          </View>
          <View style={styles.comparisonColumn}>
            <Text style={styles.columnTitle}>Server Version</Text>
            <Text style={styles.jsonText}>{JSON.stringify(serverData, null, 2)}</Text>
          </View>
        </View>
      </View>
    );
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  if (conflicts.length === 0) {
    return (
      <View style={styles.emptyContainer}>
        <Text style={styles.emptyText}>No conflicts to resolve</Text>
        <Text style={styles.emptySubtext}>
          All your data is in sync!
        </Text>
      </View>
    );
  }

  if (selectedConflict) {
    return (
      <ScrollView style={styles.container}>
        <Card style={styles.card}>
          <Card.Title
            title={`${selectedConflict.entityType} Conflict`}
            subtitle={`ID: ${selectedConflict.entityId}`}
          />
          <Card.Content>
            <Chip
              icon="alert"
              style={styles.conflictTypeChip}
            >
              {selectedConflict.conflictType}
            </Chip>
            
            <Text style={styles.timestampText}>
              Detected: {selectedConflict.timestamp.toLocaleString()}
            </Text>
            
            <Divider style={styles.divider} />
            
            {renderConflictDetails(selectedConflict)}
            
            <View style={styles.actionButtons}>
              <Button
                mode="outlined"
                onPress={() => handleResolve(selectedConflict.id, 'use_local')}
                disabled={resolving}
                style={styles.actionButton}
              >
                Use Local
              </Button>
              
              <Button
                mode="outlined"
                onPress={() => handleResolve(selectedConflict.id, 'use_server')}
                disabled={resolving}
                style={styles.actionButton}
              >
                Use Server
              </Button>
            </View>
            
            <Button
              mode="text"
              onPress={() => setSelectedConflict(null)}
              disabled={resolving}
            >
              Back to List
            </Button>
          </Card.Content>
        </Card>
      </ScrollView>
    );
  }

  return (
    <ScrollView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>
          {conflicts.length} Conflict{conflicts.length !== 1 ? 's' : ''} Found
        </Text>
        <Text style={styles.headerSubtitle}>
          Review and resolve conflicts between local and server data
        </Text>
      </View>

      {conflicts.map(conflict => (
        <Card key={conflict.id} style={styles.card}>
          <Card.Title
            title={`${conflict.entityType} - ${conflict.entityId.substring(0, 8)}...`}
            subtitle={conflict.timestamp.toLocaleString()}
            right={() => (
              <Chip
                icon="alert"
                style={styles.conflictChip}
              >
                {conflict.conflictType}
              </Chip>
            )}
          />
          <Card.Content>
            <Text style={styles.conflictDescription}>
              Local and server versions differ. Review and choose which version to keep.
            </Text>
          </Card.Content>
          <Card.Actions>
            <Button
              mode="contained"
              onPress={() => setSelectedConflict(conflict)}
            >
              Resolve
            </Button>
          </Card.Actions>
        </Card>
      ))}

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
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32
  },
  emptyText: {
    fontSize: 18,
    fontWeight: '600',
    color: '#212121',
    marginBottom: 8
  },
  emptySubtext: {
    fontSize: 14,
    color: '#757575',
    textAlign: 'center'
  },
  header: {
    padding: 16,
    backgroundColor: '#FFFFFF'
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: '#212121',
    marginBottom: 4
  },
  headerSubtitle: {
    fontSize: 14,
    color: '#757575'
  },
  card: {
    margin: 16,
    marginBottom: 0
  },
  conflictChip: {
    marginRight: 16
  },
  conflictTypeChip: {
    alignSelf: 'flex-start',
    marginBottom: 8
  },
  conflictDescription: {
    fontSize: 14,
    color: '#757575'
  },
  timestampText: {
    fontSize: 12,
    color: '#757575',
    marginBottom: 16
  },
  divider: {
    marginVertical: 16
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#212121',
    marginBottom: 12
  },
  comparisonContainer: {
    flexDirection: 'row',
    gap: 16
  },
  comparisonColumn: {
    flex: 1
  },
  columnTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#2196F3',
    marginBottom: 8
  },
  detailText: {
    fontSize: 13,
    color: '#212121',
    marginBottom: 4
  },
  jsonText: {
    fontSize: 11,
    fontFamily: 'monospace',
    color: '#212121',
    backgroundColor: '#F5F5F5',
    padding: 8,
    borderRadius: 4
  },
  actionButtons: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 16,
    marginBottom: 8
  },
  actionButton: {
    flex: 1
  },
  bottomSpacing: {
    height: 32
  }
});
