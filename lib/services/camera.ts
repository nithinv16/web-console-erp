// @ts-nocheck
/**
 * Camera Service
 * 
 * Provides comprehensive camera functionality for mobile devices including:
 * - Photo capture for documents
 * - Image compression
 * - GPS location capture
 * - Camera permission management
 * 
 * Requirements: 13.4, 13.5, 13.6
 */

export interface CameraPermissions {
  camera: boolean;
  geolocation: boolean;
}

export interface PhotoCaptureOptions {
  maxWidth?: number;
  maxHeight?: number;
  quality?: number; // 0-1
  format?: 'jpeg' | 'png' | 'webp';
  facingMode?: 'user' | 'environment';
}

export interface ImageCompressionOptions {
  maxWidth?: number;
  maxHeight?: number;
  quality?: number; // 0-1
  format?: 'jpeg' | 'png' | 'webp';
}

export interface GPSLocation {
  latitude: number;
  longitude: number;
  accuracy: number;
  altitude?: number | null;
  altitudeAccuracy?: number | null;
  heading?: number | null;
  speed?: number | null;
  timestamp: number;
}

export interface CapturedPhoto {
  dataUrl: string;
  blob: Blob;
  width: number;
  height: number;
  size: number;
  format: string;
  location?: GPSLocation;
  timestamp: number;
}

/**
 * Check if camera is available
 */
export const isCameraAvailable = (): boolean => {
  return !!(
    navigator.mediaDevices &&
    navigator.mediaDevices.getUserMedia
  );
};

/**
 * Check if geolocation is available
 */
export const isGeolocationAvailable = (): boolean => {
  return !!navigator.geolocation;
};

/**
 * Request camera permissions
 */
export const requestCameraPermission = async (): Promise<boolean> => {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: true
    });
    
    // Stop the stream immediately - we just wanted to check permission
    stream.getTracks().forEach(track => track.stop());
    
    return true;
  } catch (error) {
    console.error('Camera permission denied:', error);
    return false;
  }
};

/**
 * Request geolocation permission
 */
export const requestGeolocationPermission = async (): Promise<boolean> => {
  return new Promise((resolve) => {
    if (!isGeolocationAvailable()) {
      resolve(false);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      () => resolve(true),
      (error) => {
        console.error('Geolocation permission denied:', error);
        resolve(false);
      },
      { timeout: 5000 }
    );
  });
};

/**
 * Check all camera-related permissions
 */
export const checkPermissions = async (): Promise<CameraPermissions> => {
  const permissions: CameraPermissions = {
    camera: false,
    geolocation: false
  };

  // Check camera permission
  if (isCameraAvailable()) {
    try {
      const result = await navigator.permissions.query({ name: 'camera' as PermissionName });
      permissions.camera = result.state === 'granted';
    } catch {
      // Fallback: try to access camera
      permissions.camera = await requestCameraPermission();
    }
  }

  // Check geolocation permission
  if (isGeolocationAvailable()) {
    try {
      const result = await navigator.permissions.query({ name: 'geolocation' });
      permissions.geolocation = result.state === 'granted';
    } catch {
      // Fallback: try to access geolocation
      permissions.geolocation = await requestGeolocationPermission();
    }
  }

  return permissions;
};

/**
 * Get current GPS location
 */
export const getCurrentLocation = async (
  options?: PositionOptions
): Promise<{ location: GPSLocation | null; error: string | null }> => {
  if (!isGeolocationAvailable()) {
    return {
      location: null,
      error: 'Geolocation is not available on this device'
    };
  }

  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const location: GPSLocation = {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy: position.coords.accuracy,
          altitude: position.coords.altitude,
          altitudeAccuracy: position.coords.altitudeAccuracy,
          heading: position.coords.heading,
          speed: position.coords.speed,
          timestamp: position.timestamp
        };
        resolve({ location, error: null });
      },
      (error) => {
        let errorMessage = 'Failed to get location';
        switch (error.code) {
          case error.PERMISSION_DENIED:
            errorMessage = 'Location permission denied';
            break;
          case error.POSITION_UNAVAILABLE:
            errorMessage = 'Location information unavailable';
            break;
          case error.TIMEOUT:
            errorMessage = 'Location request timed out';
            break;
        }
        resolve({ location: null, error: errorMessage });
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 0,
        ...options
      }
    );
  });
};

/**
 * Watch GPS location changes
 */
export const watchLocation = (
  onLocationChange: (location: GPSLocation) => void,
  onError?: (error: string) => void,
  options?: PositionOptions
): number | null => {
  if (!isGeolocationAvailable()) {
    onError?.('Geolocation is not available on this device');
    return null;
  }

  const watchId = navigator.geolocation.watchPosition(
    (position) => {
      const location: GPSLocation = {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        accuracy: position.coords.accuracy,
        altitude: position.coords.altitude,
        altitudeAccuracy: position.coords.altitudeAccuracy,
        heading: position.coords.heading,
        speed: position.coords.speed,
        timestamp: position.timestamp
      };
      onLocationChange(location);
    },
    (error) => {
      let errorMessage = 'Failed to watch location';
      switch (error.code) {
        case error.PERMISSION_DENIED:
          errorMessage = 'Location permission denied';
          break;
        case error.POSITION_UNAVAILABLE:
          errorMessage = 'Location information unavailable';
          break;
        case error.TIMEOUT:
          errorMessage = 'Location request timed out';
          break;
      }
      onError?.(errorMessage);
    },
    {
      enableHighAccuracy: true,
      timeout: 10000,
      maximumAge: 0,
      ...options
    }
  );

  return watchId;
};

/**
 * Stop watching location
 */
export const clearLocationWatch = (watchId: number): void => {
  if (isGeolocationAvailable()) {
    navigator.geolocation.clearWatch(watchId);
  }
};

/**
 * Compress image
 */
export const compressImage = async (
  file: File | Blob,
  options: ImageCompressionOptions = {}
): Promise<{ blob: Blob; dataUrl: string; error: string | null }> => {
  const {
    maxWidth = 1920,
    maxHeight = 1080,
    quality = 0.8,
    format = 'jpeg'
  } = options;

  try {
    // Create image element
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);

    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = reject;
      img.src = objectUrl;
    });

    // Calculate new dimensions
    let { width, height } = img;
    
    if (width > maxWidth || height > maxHeight) {
      const ratio = Math.min(maxWidth / width, maxHeight / height);
      width = Math.round(width * ratio);
      height = Math.round(height * ratio);
    }

    // Create canvas and draw image
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Failed to get canvas context');
    }

    ctx.drawImage(img, 0, 0, width, height);

    // Clean up
    URL.revokeObjectURL(objectUrl);

    // Convert to blob
    const mimeType = `image/${format}`;
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (blob) => {
          if (blob) {
            resolve(blob);
          } else {
            reject(new Error('Failed to create blob'));
          }
        },
        mimeType,
        quality
      );
    });

    // Convert to data URL
    const dataUrl = canvas.toDataURL(mimeType, quality);

    return { blob, dataUrl, error: null };
  } catch (error) {
    console.error('Error compressing image:', error);
    return {
      blob: new Blob(),
      dataUrl: '',
      error: error instanceof Error ? error.message : 'Failed to compress image'
    };
  }
};

/**
 * Capture photo from camera
 */
export const capturePhoto = async (
  options: PhotoCaptureOptions = {}
): Promise<{ photo: CapturedPhoto | null; error: string | null }> => {
  const {
    maxWidth = 1920,
    maxHeight = 1080,
    quality = 0.8,
    format = 'jpeg',
    facingMode = 'environment'
  } = options;

  try {
    // Request camera access
    const stream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode,
        width: { ideal: maxWidth },
        height: { ideal: maxHeight }
      }
    });

    // Create video element
    const video = document.createElement('video');
    video.srcObject = stream;
    video.autoplay = true;
    video.playsInline = true;

    // Wait for video to be ready
    await new Promise((resolve) => {
      video.onloadedmetadata = resolve;
    });

    // Create canvas and capture frame
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Failed to get canvas context');
    }

    ctx.drawImage(video, 0, 0);

    // Stop camera
    stream.getTracks().forEach(track => track.stop());

    // Convert to blob
    const mimeType = `image/${format}`;
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (blob) => {
          if (blob) {
            resolve(blob);
          } else {
            reject(new Error('Failed to create blob'));
          }
        },
        mimeType,
        quality
      );
    });

    // Compress if needed
    let finalBlob = blob;
    let finalDataUrl = canvas.toDataURL(mimeType, quality);

    if (canvas.width > maxWidth || canvas.height > maxHeight) {
      const compressed = await compressImage(blob, {
        maxWidth,
        maxHeight,
        quality,
        format
      });
      
      if (!compressed.error) {
        finalBlob = compressed.blob;
        finalDataUrl = compressed.dataUrl;
      }
    }

    // Get location if available
    let location: GPSLocation | undefined;
    const { location: gpsLocation } = await getCurrentLocation();
    if (gpsLocation) {
      location = gpsLocation;
    }

    const photo: CapturedPhoto = {
      dataUrl: finalDataUrl,
      blob: finalBlob,
      width: canvas.width,
      height: canvas.height,
      size: finalBlob.size,
      format,
      location,
      timestamp: Date.now()
    };

    return { photo, error: null };
  } catch (error) {
    console.error('Error capturing photo:', error);
    return {
      photo: null,
      error: error instanceof Error ? error.message : 'Failed to capture photo'
    };
  }
};

/**
 * Convert data URL to blob
 */
export const dataUrlToBlob = (dataUrl: string): Blob | null => {
  try {
    const arr = dataUrl.split(',');
    const mimeMatch = arr[0].match(/:(.*?);/);
    if (!mimeMatch) return null;

    const mime = mimeMatch[1];
    const bstr = atob(arr[1]);
    let n = bstr.length;
    const u8arr = new Uint8Array(n);

    while (n--) {
      u8arr[n] = bstr.charCodeAt(n);
    }

    return new Blob([u8arr], { type: mime });
  } catch (error) {
    console.error('Error converting data URL to blob:', error);
    return null;
  }
};

/**
 * Convert blob to data URL
 */
export const blobToDataUrl = (blob: Blob): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
};

/**
 * Get image dimensions from file
 */
export const getImageDimensions = (
  file: File | Blob
): Promise<{ width: number; height: number }> => {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve({ width: img.width, height: img.height });
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Failed to load image'));
    };

    img.src = objectUrl;
  });
};

/**
 * Format location for display
 */
export const formatLocation = (location: GPSLocation): string => {
  const lat = location.latitude.toFixed(6);
  const lng = location.longitude.toFixed(6);
  return `${lat}, ${lng}`;
};

/**
 * Format location as Google Maps URL
 */
export const getGoogleMapsUrl = (location: GPSLocation): string => {
  return `https://www.google.com/maps?q=${location.latitude},${location.longitude}`;
};

/**
 * Calculate distance between two locations (in meters)
 */
export const calculateDistance = (
  loc1: GPSLocation,
  loc2: GPSLocation
): number => {
  const R = 6371e3; // Earth's radius in meters
  const φ1 = (loc1.latitude * Math.PI) / 180;
  const φ2 = (loc2.latitude * Math.PI) / 180;
  const Δφ = ((loc2.latitude - loc1.latitude) * Math.PI) / 180;
  const Δλ = ((loc2.longitude - loc1.longitude) * Math.PI) / 180;

  const a =
    Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
    Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return R * c;
};

/**
 * Format file size
 */
export const formatFileSize = (bytes: number): string => {
  if (bytes === 0) return '0 Bytes';

  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));

  return Math.round((bytes / Math.pow(k, i)) * 100) / 100 + ' ' + sizes[i];
};
