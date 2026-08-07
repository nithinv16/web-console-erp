/**
 * Photo Capture Screen
 * Screen for capturing customer, shop, and order photos
 */

import React, { useState, useEffect } from 'react';
import {
  View,
  StyleSheet,
  ScrollView,
  Image,
  Alert,
  TouchableOpacity,
  Dimensions,
} from 'react-native';
import {
  Text,
  Button,
  Card,
  IconButton,
  TextInput,
  Chip,
  ActivityIndicator,
} from 'react-native-paper';
import { cameraService, PhotoMetadata, CaptureOptions } from '../services/cameraService';

const { width } = Dimensions.get('window');
const PHOTO_SIZE = (width - 48) / 3; // 3 photos per row with padding

interface PhotoCaptureScreenProps {
  route: {
    params: {
      type: PhotoMetadata['type'];
      relatedId: string;
      relatedName: string; // Customer name, order number, etc.
    };
  };
  navigation: any;
}

export default function PhotoCaptureScreen({ route, navigation }: PhotoCaptureScreenProps) {
  const { type, relatedId, relatedName } = route.params;
  
  const [photos, setPhotos] = useState<PhotoMetadata[]>([]);
  const [loading, setLoading] = useState(false);
  const [notes, setNotes] = useState('');
  const [includeLocation, setIncludeLocation] = useState(true);

  useEffect(() => {
    loadPhotos();
  }, []);

  const loadPhotos = async () => {
    try {
      const existingPhotos = await cameraService.getPhotos(type, relatedId);
      setPhotos(existingPhotos);
    } catch (error) {
      console.error('Error loading photos:', error);
      Alert.alert('Error', 'Failed to load photos');
    }
  };

  const handleCapturePhoto = async () => {
    try {
      setLoading(true);

      const options: CaptureOptions = {
        type,
        relatedId,
        notes: notes.trim() || undefined,
        includeLocation,
        quality: 0.7,
        maxWidth: 1920,
        maxHeight: 1080,
      };

      const photo = await cameraService.capturePhoto(options);
      
      if (photo) {
        setPhotos([photo, ...photos]);
        setNotes(''); // Clear notes after capture
        Alert.alert('Success', 'Photo captured successfully');
      }
    } catch (error) {
      console.error('Error capturing photo:', error);
      Alert.alert('Error', 'Failed to capture photo. Please check camera permissions.');
    } finally {
      setLoading(false);
    }
  };

  const handlePickFromGallery = async () => {
    try {
      setLoading(true);

      const options: CaptureOptions = {
        type,
        relatedId,
        notes: notes.trim() || undefined,
        includeLocation,
        quality: 0.7,
        maxWidth: 1920,
        maxHeight: 1080,
      };

      const photo = await cameraService.pickFromGallery(options);
      
      if (photo) {
        setPhotos([photo, ...photos]);
        setNotes(''); // Clear notes after selection
        Alert.alert('Success', 'Photo added successfully');
      }
    } catch (error) {
      console.error('Error picking photo:', error);
      Alert.alert('Error', 'Failed to pick photo. Please check permissions.');
    } finally {
      setLoading(false);
    }
  };

  const handleDeletePhoto = async (photoId: string) => {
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
              setPhotos(photos.filter(p => p.id !== photoId));
              Alert.alert('Success', 'Photo deleted');
            } catch (error) {
              console.error('Error deleting photo:', error);
              Alert.alert('Error', 'Failed to delete photo');
            }
          },
        },
      ]
    );
  };

  const getPhotoTypeLabel = () => {
    switch (type) {
      case 'customer':
        return 'Customer Photos';
      case 'shop':
        return 'Shop Photos';
      case 'order':
        return 'Order Photos';
      case 'product':
        return 'Product Photos';
      case 'delivery':
        return 'Delivery Photos';
      default:
        return 'Photos';
    }
  };

  const getPhotoTypeDescription = () => {
    switch (type) {
      case 'customer':
        return 'Capture photos of the customer for identification';
      case 'shop':
        return 'Capture photos of the shop exterior and interior';
      case 'order':
        return 'Capture photos of products being ordered';
      case 'product':
        return 'Capture photos of products for catalog';
      case 'delivery':
        return 'Capture proof of delivery photos';
      default:
        return 'Capture photos';
    }
  };

  return (
    <View style={styles.container}>
      <ScrollView style={styles.scrollView}>
        {/* Header Card */}
        <Card style={styles.headerCard}>
          <Card.Content>
            <Text variant="titleLarge">{getPhotoTypeLabel()}</Text>
            <Text variant="bodyMedium" style={styles.subtitle}>
              {relatedName}
            </Text>
            <Text variant="bodySmall" style={styles.description}>
              {getPhotoTypeDescription()}
            </Text>
          </Card.Content>
        </Card>

        {/* Capture Options */}
        <Card style={styles.optionsCard}>
          <Card.Content>
            <Text variant="titleMedium" style={styles.sectionTitle}>
              Photo Options
            </Text>

            <TextInput
              label="Notes (Optional)"
              value={notes}
              onChangeText={setNotes}
              mode="outlined"
              multiline
              numberOfLines={2}
              style={styles.notesInput}
              placeholder="Add notes about this photo..."
            />

            <View style={styles.chipContainer}>
              <Chip
                selected={includeLocation}
                onPress={() => setIncludeLocation(!includeLocation)}
                icon={includeLocation ? 'map-marker' : 'map-marker-outline'}
                style={styles.chip}
              >
                Include Location
              </Chip>
            </View>
          </Card.Content>
        </Card>

        {/* Capture Buttons */}
        <View style={styles.buttonContainer}>
          <Button
            mode="contained"
            onPress={handleCapturePhoto}
            icon="camera"
            style={styles.captureButton}
            disabled={loading}
          >
            Take Photo
          </Button>

          <Button
            mode="outlined"
            onPress={handlePickFromGallery}
            icon="image"
            style={styles.galleryButton}
            disabled={loading}
          >
            Choose from Gallery
          </Button>
        </View>

        {/* Loading Indicator */}
        {loading && (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" />
            <Text style={styles.loadingText}>Processing photo...</Text>
          </View>
        )}

        {/* Photos Grid */}
        <Card style={styles.photosCard}>
          <Card.Content>
            <View style={styles.photosHeader}>
              <Text variant="titleMedium">
                Captured Photos ({photos.length})
              </Text>
              {photos.length > 0 && (
                <Chip icon="cloud-upload" size="small">
                  {photos.filter(p => p.syncStatus === 'pending').length} pending
                </Chip>
              )}
            </View>

            {photos.length === 0 ? (
              <View style={styles.emptyState}>
                <IconButton icon="camera-outline" size={48} />
                <Text variant="bodyMedium" style={styles.emptyText}>
                  No photos captured yet
                </Text>
                <Text variant="bodySmall" style={styles.emptySubtext}>
                  Tap "Take Photo" to get started
                </Text>
              </View>
            ) : (
              <View style={styles.photosGrid}>
                {photos.map((photo) => (
                  <View key={photo.id} style={styles.photoContainer}>
                    <TouchableOpacity
                      onPress={() => {
                        // In production, open full-screen photo viewer
                        Alert.alert('Photo', photo.notes || 'No notes');
                      }}
                    >
                      <Image
                        source={{ uri: photo.localPath }}
                        style={styles.photoThumbnail}
                        resizeMode="cover"
                      />
                    </TouchableOpacity>

                    {/* Sync Status Badge */}
                    <View style={styles.syncBadge}>
                      {photo.syncStatus === 'pending' && (
                        <Chip
                          icon="cloud-upload"
                          textStyle={styles.badgeText}
                          style={styles.pendingBadge}
                        >
                          Pending
                        </Chip>
                      )}
                      {photo.syncStatus === 'synced' && (
                        <Chip
                          icon="check"
                          textStyle={styles.badgeText}
                          style={styles.syncedBadge}
                        >
                          Synced
                        </Chip>
                      )}
                      {photo.syncStatus === 'failed' && (
                        <Chip
                          icon="alert"
                          textStyle={styles.badgeText}
                          style={styles.failedBadge}
                        >
                          Failed
                        </Chip>
                      )}
                    </View>

                    {/* Delete Button */}
                    <IconButton
                      icon="delete"
                      size={20}
                      onPress={() => handleDeletePhoto(photo.id)}
                      style={styles.deleteButton}
                      iconColor="#fff"
                    />

                    {/* Location Badge */}
                    {photo.latitude && photo.longitude && (
                      <View style={styles.locationBadge}>
                        <IconButton
                          icon="map-marker"
                          size={16}
                          iconColor="#fff"
                        />
                      </View>
                    )}
                  </View>
                ))}
              </View>
            )}
          </Card.Content>
        </Card>

        {/* Info Card */}
        <Card style={styles.infoCard}>
          <Card.Content>
            <Text variant="bodySmall" style={styles.infoText}>
              💡 Photos are stored locally and will be synced to the server when you have an internet connection.
            </Text>
          </Card.Content>
        </Card>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  scrollView: {
    flex: 1,
  },
  headerCard: {
    margin: 16,
    marginBottom: 8,
  },
  subtitle: {
    marginTop: 4,
    color: '#666',
  },
  description: {
    marginTop: 8,
    color: '#999',
  },
  optionsCard: {
    margin: 16,
    marginTop: 8,
    marginBottom: 8,
  },
  sectionTitle: {
    marginBottom: 12,
  },
  notesInput: {
    marginBottom: 12,
  },
  chipContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  chip: {
    marginRight: 8,
    marginBottom: 8,
  },
  buttonContainer: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    gap: 8,
    marginBottom: 8,
  },
  captureButton: {
    flex: 1,
  },
  galleryButton: {
    flex: 1,
  },
  loadingContainer: {
    alignItems: 'center',
    padding: 20,
  },
  loadingText: {
    marginTop: 8,
    color: '#666',
  },
  photosCard: {
    margin: 16,
    marginTop: 8,
  },
  photosHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  emptyState: {
    alignItems: 'center',
    padding: 32,
  },
  emptyText: {
    marginTop: 8,
    color: '#666',
  },
  emptySubtext: {
    marginTop: 4,
    color: '#999',
  },
  photosGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  photoContainer: {
    width: PHOTO_SIZE,
    height: PHOTO_SIZE,
    position: 'relative',
  },
  photoThumbnail: {
    width: '100%',
    height: '100%',
    borderRadius: 8,
  },
  syncBadge: {
    position: 'absolute',
    top: 4,
    left: 4,
  },
  badgeText: {
    fontSize: 10,
  },
  pendingBadge: {
    backgroundColor: '#FFA726',
  },
  syncedBadge: {
    backgroundColor: '#66BB6A',
  },
  failedBadge: {
    backgroundColor: '#EF5350',
  },
  deleteButton: {
    position: 'absolute',
    top: 0,
    right: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
  },
  locationBadge: {
    position: 'absolute',
    bottom: 4,
    right: 4,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    borderRadius: 16,
  },
  infoCard: {
    margin: 16,
    marginTop: 8,
    marginBottom: 32,
    backgroundColor: '#E3F2FD',
  },
  infoText: {
    color: '#1976D2',
  },
});
