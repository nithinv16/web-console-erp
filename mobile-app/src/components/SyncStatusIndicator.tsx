/**
 * Sync Status Indicator Component
 * Shows real-time sync status with progress
 */

import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { ActivityIndicator, ProgressBar, IconButton } from 'react-native-paper';
import { offlineSyncManager, SyncStatus } from '../services/offlineSyncManager';

interface SyncStatusIndicatorProps {
  onPress?: () => void;
  showDetails?: boolean;
}

export const SyncStatusIndicator: React.FC<SyncStatusIndicatorProps> = ({
  onPress,
  showDetails = false
}) => {
  const [status, setStatus] = useState<SyncStatus>('idle');
  const [progress, setProgress] = useState(0);
  const [message, setMessage] = useState('');
  const [stats, setStats] = useState({
    pendingItems: 0,
    failedItems: 0,
    conflictItems: 0
  });

  useEffect(() => {
    // Subscribe to sync status updates
    const unsubscribe = offlineSyncManager.onStatusUpdate(update => {
      setStatus(update.status);
      setProgress(update.progress);
      setMessage(update.message);
    });

    // Load initial stats
    loadStats();

    // Refresh stats every 30 seconds
    const interval = setInterval(loadStats, 30000);

    return () => {
      unsubscribe();
      clearInterval(interval);
    };
  }, []);

  const loadStats = async () => {
    const syncStats = await offlineSyncManager.getSyncStats();
    setStats({
      pendingItems: syncStats.pendingItems,
      failedItems: syncStats.failedItems,
      conflictItems: syncStats.conflictItems
    });
  };

  const getStatusColor = (): string => {
    switch (status) {
      case 'syncing':
        return '#2196F3';
      case 'success':
        return '#4CAF50';
      case 'error':
        return '#F44336';
      default:
        return '#9E9E9E';
    }
  };

  const getStatusIcon = (): string => {
    switch (status) {
      case 'syncing':
        return 'sync';
      case 'success':
        return 'check-circle';
      case 'error':
        return 'alert-circle';
      default:
        return 'cloud-outline';
    }
  };

  const getStatusText = (): string => {
    if (status === 'syncing') {
      return message || 'Syncing...';
    }
    
    if (stats.pendingItems > 0) {
      return `${stats.pendingItems} pending`;
    }
    
    if (stats.failedItems > 0) {
      return `${stats.failedItems} failed`;
    }
    
    if (stats.conflictItems > 0) {
      return `${stats.conflictItems} conflicts`;
    }
    
    return 'All synced';
  };

  return (
    <TouchableOpacity
      style={[styles.container, { borderColor: getStatusColor() }]}
      onPress={onPress}
      disabled={!onPress}
    >
      <View style={styles.content}>
        {status === 'syncing' ? (
          <ActivityIndicator size="small" color={getStatusColor()} />
        ) : (
          <IconButton
            icon={getStatusIcon()}
            size={20}
            iconColor={getStatusColor()}
            style={styles.icon}
          />
        )}
        
        <View style={styles.textContainer}>
          <Text style={[styles.statusText, { color: getStatusColor() }]}>
            {getStatusText()}
          </Text>
          
          {status === 'syncing' && (
            <ProgressBar
              progress={progress / 100}
              color={getStatusColor()}
              style={styles.progressBar}
            />
          )}
          
          {showDetails && status !== 'syncing' && (
            <Text style={styles.detailsText}>
              {stats.pendingItems > 0 && `${stats.pendingItems} pending • `}
              {stats.failedItems > 0 && `${stats.failedItems} failed • `}
              {stats.conflictItems > 0 && `${stats.conflictItems} conflicts`}
            </Text>
          )}
        </View>
      </View>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  container: {
    borderWidth: 1,
    borderRadius: 8,
    padding: 8,
    backgroundColor: '#FFFFFF'
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center'
  },
  icon: {
    margin: 0
  },
  textContainer: {
    flex: 1,
    marginLeft: 8
  },
  statusText: {
    fontSize: 14,
    fontWeight: '600'
  },
  progressBar: {
    marginTop: 4,
    height: 4,
    borderRadius: 2
  },
  detailsText: {
    fontSize: 12,
    color: '#757575',
    marginTop: 2
  }
});
