/**
 * Camera Service
 * Handles photo capture functionality for customer, shop, and order photos
 */

import * as Camera from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system';
import { database } from '../database/database';
import { syncService } from './syncService';

export interface PhotoMetadata {
  id: string;
  type: 'customer' | 'shop' | 'order' | 'product' | 'delivery';
  relatedId: string; // customer_id, order_id, etc.
  uri: string;
  localPath: string;
  timestamp: Date;
  latitude?: number;
  longitude?: number;
  notes?: string;
  syncStatus: 'pending' | 'synced' | 'failed';
}

export interface CaptureOptions {
  type: PhotoMetadata['type'];
  relatedId: string;
  notes?: string;
  includeLocation?: boolean;
  quality?: number; // 0-1
  maxWidth?: number;
  maxHeight?: number;
}

class CameraService {
  private cameraPermission: boolean = false;
  private mediaLibraryPermission: boolean = false;

  /**
   * Request camera permissions
   */
  async requestCameraPermission(): Promise<boolean> {
    try {
      const { status } = await Camera.requestCameraPermissionsAsync();
      this.cameraPermission = status === 'granted';
      return this.cameraPermission;
    } catch (error) {
      console.error('Error requesting camera permission:', error);
      return false;
    }
  }

  /**
   * Request media library permissions
   */
  async requestMediaLibraryPermission(): Promise<boolean> {
    try {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      this.mediaLibraryPermission = status === 'granted';
      return this.mediaLibraryPermission;
    } catch (error) {
      console.error('Error requesting media library permission:', error);
      return false;
    }
  }

  /**
   * Check if camera permission is granted
   */
  async hasCameraPermission(): Promise<boolean> {
    const { status } = await Camera.getCameraPermissionsAsync();
    this.cameraPermission = status === 'granted';
    return this.cameraPermission;
  }

  /**
   * Capture photo using camera
   */
  async capturePhoto(options: CaptureOptions): Promise<PhotoMetadata | null> {
    try {
      // Check permissions
      const hasPermission = await this.hasCameraPermission();
      if (!hasPermission) {
        const granted = await this.requestCameraPermission();
        if (!granted) {
          throw new Error('Camera permission not granted');
        }
      }

      // Launch camera
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        quality: options.quality || 0.7,
        allowsEditing: true,
        aspect: [4, 3],
        exif: true,
      });

      if (result.canceled) {
        return null;
      }

      // Process and save photo
      return await this.processAndSavePhoto(result.assets[0], options);
    } catch (error) {
      console.error('Error capturing photo:', error);
      throw error;
    }
  }

  /**
   * Pick photo from gallery
   */
  async pickFromGallery(options: CaptureOptions): Promise<PhotoMetadata | null> {
    try {
      // Check permissions
      const hasPermission = this.mediaLibraryPermission || 
        await this.requestMediaLibraryPermission();
      
      if (!hasPermission) {
        throw new Error('Media library permission not granted');
      }

      // Launch image picker
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        quality: options.quality || 0.7,
        allowsEditing: true,
        aspect: [4, 3],
        exif: true,
      });

      if (result.canceled) {
        return null;
      }

      // Process and save photo
      return await this.processAndSavePhoto(result.assets[0], options);
    } catch (error) {
      console.error('Error picking photo from gallery:', error);
      throw error;
    }
  }

  /**
   * Process and save photo to local storage
   */
  private async processAndSavePhoto(
    asset: ImagePicker.ImagePickerAsset,
    options: CaptureOptions
  ): Promise<PhotoMetadata> {
    try {
      // Generate unique filename
      const timestamp = Date.now();
      const filename = `${options.type}_${options.relatedId}_${timestamp}.jpg`;
      const localPath = `${FileSystem.documentDirectory}photos/${filename}`;

      // Ensure photos directory exists
      const photosDir = `${FileSystem.documentDirectory}photos`;
      const dirInfo = await FileSystem.getInfoAsync(photosDir);
      if (!dirInfo.exists) {
        await FileSystem.makeDirectoryAsync(photosDir, { intermediates: true });
      }

      // Resize and compress if needed
      let finalUri = asset.uri;
      if (options.maxWidth || options.maxHeight) {
        // In production, you'd use expo-image-manipulator here
        // For now, we'll use the original
      }

      // Copy to local storage
      await FileSystem.copyAsync({
        from: finalUri,
        to: localPath,
      });

      // Get location if requested
      let latitude: number | undefined;
      let longitude: number | undefined;
      if (options.includeLocation && asset.exif) {
        latitude = asset.exif.GPSLatitude;
        longitude = asset.exif.GPSLongitude;
      }

      // Create photo metadata
      const photoId = `photo_${timestamp}_${Math.random().toString(36).substr(2, 9)}`;
      const photoMetadata: PhotoMetadata = {
        id: photoId,
        type: options.type,
        relatedId: options.relatedId,
        uri: asset.uri,
        localPath,
        timestamp: new Date(),
        latitude,
        longitude,
        notes: options.notes,
        syncStatus: 'pending',
      };

      // Save to database
      await this.savePhotoToDatabase(photoMetadata);

      // Add to sync queue
      await syncService.addToSyncQueue('photo', photoId, 'create', photoMetadata);

      return photoMetadata;
    } catch (error) {
      console.error('Error processing photo:', error);
      throw error;
    }
  }

  /**
   * Save photo metadata to database
   */
  private async savePhotoToDatabase(photo: PhotoMetadata): Promise<void> {
    const db = await database.getDatabase();
    
    await db.runAsync(
      `INSERT INTO photos (
        id, type, related_id, uri, local_path, timestamp,
        latitude, longitude, notes, sync_status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        photo.id,
        photo.type,
        photo.relatedId,
        photo.uri,
        photo.localPath,
        photo.timestamp.toISOString(),
        photo.latitude || null,
        photo.longitude || null,
        photo.notes || null,
        photo.syncStatus,
      ]
    );
  }

  /**
   * Get photos by type and related ID
   */
  async getPhotos(type: PhotoMetadata['type'], relatedId: string): Promise<PhotoMetadata[]> {
    const db = await database.getDatabase();
    
    const rows = await db.getAllAsync<any>(
      'SELECT * FROM photos WHERE type = ? AND related_id = ? ORDER BY timestamp DESC',
      [type, relatedId]
    );

    return rows.map(row => ({
      id: row.id,
      type: row.type,
      relatedId: row.related_id,
      uri: row.uri,
      localPath: row.local_path,
      timestamp: new Date(row.timestamp),
      latitude: row.latitude,
      longitude: row.longitude,
      notes: row.notes,
      syncStatus: row.sync_status,
    }));
  }

  /**
   * Get all pending photos for sync
   */
  async getPendingPhotos(): Promise<PhotoMetadata[]> {
    const db = await database.getDatabase();
    
    const rows = await db.getAllAsync<any>(
      'SELECT * FROM photos WHERE sync_status = ? ORDER BY timestamp ASC',
      ['pending']
    );

    return rows.map(row => ({
      id: row.id,
      type: row.type,
      relatedId: row.related_id,
      uri: row.uri,
      localPath: row.local_path,
      timestamp: new Date(row.timestamp),
      latitude: row.latitude,
      longitude: row.longitude,
      notes: row.notes,
      syncStatus: row.sync_status,
    }));
  }

  /**
   * Update photo sync status
   */
  async updatePhotoSyncStatus(
    photoId: string,
    status: PhotoMetadata['syncStatus']
  ): Promise<void> {
    const db = await database.getDatabase();
    
    await db.runAsync(
      'UPDATE photos SET sync_status = ? WHERE id = ?',
      [status, photoId]
    );
  }

  /**
   * Delete photo
   */
  async deletePhoto(photoId: string): Promise<void> {
    const db = await database.getDatabase();
    
    // Get photo info
    const photo = await db.getFirstAsync<any>(
      'SELECT * FROM photos WHERE id = ?',
      [photoId]
    );

    if (!photo) {
      throw new Error('Photo not found');
    }

    // Delete file from storage
    try {
      const fileInfo = await FileSystem.getInfoAsync(photo.local_path);
      if (fileInfo.exists) {
        await FileSystem.deleteAsync(photo.local_path);
      }
    } catch (error) {
      console.error('Error deleting photo file:', error);
    }

    // Delete from database
    await db.runAsync('DELETE FROM photos WHERE id = ?', [photoId]);
  }

  /**
   * Get photo file size
   */
  async getPhotoSize(localPath: string): Promise<number> {
    try {
      const fileInfo = await FileSystem.getInfoAsync(localPath);
      return fileInfo.exists && 'size' in fileInfo ? fileInfo.size : 0;
    } catch (error) {
      console.error('Error getting photo size:', error);
      return 0;
    }
  }

  /**
   * Compress photo for upload
   */
  async compressPhoto(localPath: string, quality: number = 0.7): Promise<string> {
    // In production, use expo-image-manipulator
    // For now, return original path
    return localPath;
  }

  /**
   * Get total storage used by photos
   */
  async getTotalStorageUsed(): Promise<number> {
    const db = await database.getDatabase();
    const photos = await db.getAllAsync<any>('SELECT local_path FROM photos');
    
    let totalSize = 0;
    for (const photo of photos) {
      totalSize += await this.getPhotoSize(photo.local_path);
    }
    
    return totalSize;
  }

  /**
   * Clean up old synced photos (optional)
   */
  async cleanupOldPhotos(daysOld: number = 30): Promise<number> {
    const db = await database.getDatabase();
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - daysOld);

    // Get old synced photos
    const oldPhotos = await db.getAllAsync<any>(
      'SELECT * FROM photos WHERE sync_status = ? AND timestamp < ?',
      ['synced', cutoffDate.toISOString()]
    );

    let deletedCount = 0;
    for (const photo of oldPhotos) {
      try {
        await this.deletePhoto(photo.id);
        deletedCount++;
      } catch (error) {
        console.error('Error deleting old photo:', error);
      }
    }

    return deletedCount;
  }
}

export const cameraService = new CameraService();
