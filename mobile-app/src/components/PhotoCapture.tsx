/**
 * Photo Capture Component
 * Reusable component for capturing photos inline
 */

import React, { useState } from 'react';
import {
  View,
  StyleSheet,
  Image,
  TouchableOpacity,
  Alert,
  ScrollView,
} from 'react-native';
import {
  Button,
  IconButton,
  Text,
  ActivityIndicator,
  Menu,
} from 'react-native-paper';
import { cameraService, PhotoMetadata, CaptureOptions } from '../services/cameraService';

interface PhotoCaptureProps {
  type: PhotoMetadata['type'];
  relatedId: string;
  maxPhotos?: number;
  onPhotosChange?: (photos: PhotoMetadata[]) => void;
  includeLocation?: boolean;
  quality?: number;
  showNotes?: boolean;
}

export default function PhotoCapture({
  type,
  relatedId,
  maxPhotos = 10,
  onPhotosChange,
  includeLocation = true,
  quality = 0.7,
  showNotes = false,
}: PhotoCaptureProps) {
  const [photos, setPhotos] = useState<PhotoMetadata[]>([]);
  const [loading, setLoading] = useState(false);
  const [menuVisible, setMenuVisible] = useState(false);

  const updatePhotos = (newPhotos: PhotoMetadata[]) => {
    setPhotos(newPhotos);
    onPhotosChange?.(newPhotos);
  };

  const handleCapturePhoto = async () => {
    if (photos.length >= maxPhotos) {
      Alert.alert('Limit Reached', `Maximum ${maxPhotos} photos allowed`);
      return;
    }

    try {
      setLoading(true);
      setMenuVisible(false);

      const options: CaptureOptions = {
        type,
        relatedId,
        includeLocation,
        quality,
      };

      const photo = await cameraService.capturePhoto(options);
      
      if (photo) {
        updatePhotos([...photos, photo]);
      }
    } catch (error) {
      console.error('Error capturing photo:', error);
      Alert.alert('Error', 'Failed to capture photo');
    } finally {
      setLoading(false);
    }
  };

  const handlePickFromGallery = async () => {
    if (photos.length >= maxPhotos) {
      Alert.alert('Limit Reached', `Maximum ${maxPhotos} photos allowed`);
      return;
    }

    try {
      setLoading(false);
      setMenuVisible(false);

      const options: CaptureOptions = {
        type,
        relatedId,
        includeLocation,
        quality,
      };

      const photo = await cameraService.pickFromGallery(options);
      
      if (photo) {
        updatePhotos([...photos, photo]);
      }
    } catch (error) {
      console.error('Error picking photo:', error);
      Alert.alert('Error', 'Failed to pick photo');
    } finally {
      setLoading(false);
    }
  };

  const handleDeletePhoto = (photoId: string) => {
    Alert.alert(
      'Delete Photo',
      'Are you sure you want to delete this photo?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await cameraService.deletePhoto(photoId);
              updatePhotos(photos.filter(p => p.id !== photoId));
            } catch (error) {
              console.error('Error deleting photo:', error);
              Alert.alert('Error', 'Failed to delete photo');
            }
          },
        },
      ]
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text variant="titleSmall">Photos ({photos.length}/{maxPhotos})</Text>
        
        <Menu
          visible={menuVisible}
          onDismiss={() => setMenuVisible(false)}
          anchor={
            <Button
              mode="outlined"
              onPress={() => setMenuVisible(true)}
              icon="camera"
              disabled={loading || photos.length >= maxPhotos}
              compact
            >
              Add Photo
            </Button>
          }
        >
          <Menu.Item
            onPress={handleCapturePhoto}
            title="Take Photo"
            leadingIcon="camera"
          />
          <Menu.Item
            onPress={handlePickFromGallery}
            title="Choose from Gallery"
            leadingIcon="image"
          />
        </Menu>
      </View>

      {loading && (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="small" />
          <Text variant="bodySmall" style={styles.loadingText}>
            Processing...
          </Text>
        </View>
      )}

      {photos.length > 0 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.photosScroll}
        >
          {photos.map((photo) => (
            <View key={photo.id} style={styles.photoContainer}>
              <Image
                source={{ uri: photo.localPath }}
                style={styles.photoThumbnail}
                resizeMode="cover"
              />
              
              <IconButton
                icon="close-circle"
                size={20}
                onPress={() => handleDeletePhoto(photo.id)}
                style={styles.deleteButton}
                iconColor="#fff"
              />

              {photo.syncStatus === 'pending' && (
                <View style={styles.syncBadge}>
                  <IconButton
                    icon="cloud-upload"
                    size={16}
                    iconColor="#FFA726"
                  />
                </View>
              )}
            </View>
          ))}
        </ScrollView>
      )}

      {photos.length === 0 && !loading && (
        <View style={styles.emptyState}>
          <IconButton icon="camera-outline" size={32} />
          <Text variant="bodySmall" style={styles.emptyText}>
            No photos added yet
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginVertical: 8,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  loadingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    backgroundColor: '#f5f5f5',
    borderRadius: 8,
  },
  loadingText: {
    marginLeft: 8,
    color: '#666',
  },
  photosScroll: {
    marginTop: 8,
  },
  photoContainer: {
    width: 100,
    height: 100,
    marginRight: 8,
    position: 'relative',
  },
  photoThumbnail: {
    width: '100%',
    height: '100%',
    borderRadius: 8,
  },
  deleteButton: {
    position: 'absolute',
    top: -8,
    right: -8,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
  },
  syncBadge: {
    position: 'absolute',
    bottom: 4,
    right: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    borderRadius: 16,
  },
  emptyState: {
    alignItems: 'center',
    padding: 24,
    backgroundColor: '#f5f5f5',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e0e0e0',
    borderStyle: 'dashed',
  },
  emptyText: {
    marginTop: 4,
    color: '#999',
  },
});
