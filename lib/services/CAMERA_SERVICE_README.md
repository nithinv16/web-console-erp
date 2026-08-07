# Camera Service Documentation

## Overview

The Camera Service provides comprehensive mobile camera functionality for the ERP system, including barcode scanning, photo capture, image compression, and GPS location tracking. This service is designed to work seamlessly on mobile devices and supports all modern browsers.

## Features

### 1. Barcode Scanning
- Camera-based barcode and QR code scanning
- Support for multiple barcode formats (EAN-13, EAN-8, UPC-A, Code128, QR codes)
- Manual entry fallback
- Flashlight control
- Camera switching (front/back)
- Real-time scanning with visual feedback

### 2. Photo Capture
- High-quality photo capture from device camera
- Automatic image compression
- GPS location tagging
- Camera switching (front/back)
- Flashlight control
- Preview and retake functionality

### 3. Image Compression
- Adjustable quality settings (10-100%)
- Size presets (Small, Medium, Large, Original)
- Format conversion (JPEG, PNG, WebP)
- Real-time compression preview
- Size comparison and reduction percentage

### 4. GPS Location Tracking
- High-accuracy location capture
- Continuous location tracking
- Altitude, speed, and heading information
- Google Maps integration
- Distance calculation between locations

## Requirements

**Browser Support:**
- Chrome/Edge 90+
- Safari 14+
- Firefox 88+

**Permissions Required:**
- Camera access
- Geolocation access (optional, for GPS features)

**Dependencies:**
- `react-webcam`: Camera access
- `@zxing/library`: Barcode scanning

## Installation

The camera service is already integrated into the project. No additional installation is required.

## Usage

### Basic Photo Capture

```typescript
import { capturePhoto } from '@/lib/services/camera';

const handleCapture = async () => {
  const { photo, error } = await capturePhoto({
    maxWidth: 1920,
    maxHeight: 1080,
    quality: 0.8,
    format: 'jpeg',
    facingMode: 'environment'
  });

  if (photo) {
    console.log('Photo captured:', photo);
    // Upload photo.blob to server
  } else {
    console.error('Capture failed:', error);
  }
};
```

### Image Compression

```typescript
import { compressImage } from '@/lib/services/camera';

const handleCompress = async (file: File) => {
  const { blob, dataUrl, error } = await compressImage(file, {
    maxWidth: 1280,
    maxHeight: 720,
    quality: 0.7,
    format: 'jpeg'
  });

  if (!error) {
    console.log('Original size:', file.size);
    console.log('Compressed size:', blob.size);
    console.log('Reduction:', ((1 - blob.size / file.size) * 100).toFixed(1) + '%');
  }
};
```

### GPS Location

```typescript
import { getCurrentLocation, watchLocation } from '@/lib/services/camera';

// Get current location once
const getLocation = async () => {
  const { location, error } = await getCurrentLocation();
  
  if (location) {
    console.log('Latitude:', location.latitude);
    console.log('Longitude:', location.longitude);
    console.log('Accuracy:', location.accuracy);
  }
};

// Watch location continuously
const startTracking = () => {
  const watchId = watchLocation(
    (location) => {
      console.log('Location updated:', location);
    },
    (error) => {
      console.error('Location error:', error);
    }
  );

  // Stop tracking later
  // clearLocationWatch(watchId);
};
```

### Check Permissions

```typescript
import { checkPermissions } from '@/lib/services/camera';

const checkAccess = async () => {
  const permissions = await checkPermissions();
  
  console.log('Camera access:', permissions.camera);
  console.log('Location access:', permissions.geolocation);
};
```

## Components

### PhotoCapture Component

```typescript
import PhotoCapture from '@/components/common/PhotoCapture';

<PhotoCapture
  open={open}
  onClose={() => setOpen(false)}
  onCapture={(photo) => {
    console.log('Photo captured:', photo);
    // Handle photo upload
  }}
  captureLocation={true}
  compressionOptions={{
    maxWidth: 1920,
    maxHeight: 1080,
    quality: 0.8
  }}
/>
```

### ImageCompressor Component

```typescript
import ImageCompressor from '@/components/common/ImageCompressor';

<ImageCompressor
  open={open}
  onClose={() => setOpen(false)}
  onCompress={(blob, dataUrl) => {
    console.log('Image compressed:', blob.size);
    // Handle compressed image
  }}
  file={selectedFile}
/>
```

### LocationTracker Component

```typescript
import LocationTracker from '@/components/common/LocationTracker';

<LocationTracker
  onLocationChange={(location) => {
    console.log('Location:', location);
  }}
  autoStart={true}
  showMap={true}
  continuous={false}
/>
```

### BarcodeScanner Component

```typescript
import BarcodeScanner from '@/components/barcode/BarcodeScanner';

<BarcodeScanner
  open={open}
  onClose={() => setOpen(false)}
  onScan={(barcode) => {
    console.log('Scanned:', barcode);
    // Handle barcode
  }}
  allowManualEntry={true}
/>
```

## API Reference

### Camera Service Functions

#### `isCameraAvailable(): boolean`
Check if camera is available on the device.

#### `isGeolocationAvailable(): boolean`
Check if geolocation is available on the device.

#### `requestCameraPermission(): Promise<boolean>`
Request camera permission from the user.

#### `requestGeolocationPermission(): Promise<boolean>`
Request geolocation permission from the user.

#### `checkPermissions(): Promise<CameraPermissions>`
Check all camera-related permissions.

#### `getCurrentLocation(options?: PositionOptions): Promise<{location: GPSLocation | null, error: string | null}>`
Get current GPS location.

#### `watchLocation(onLocationChange, onError?, options?): number | null`
Watch GPS location changes continuously.

#### `clearLocationWatch(watchId: number): void`
Stop watching location.

#### `compressImage(file: File | Blob, options?: ImageCompressionOptions): Promise<{blob: Blob, dataUrl: string, error: string | null}>`
Compress an image file.

#### `capturePhoto(options?: PhotoCaptureOptions): Promise<{photo: CapturedPhoto | null, error: string | null}>`
Capture photo from camera.

#### `getImageDimensions(file: File | Blob): Promise<{width: number, height: number}>`
Get image dimensions from file.

#### `formatLocation(location: GPSLocation): string`
Format location for display.

#### `getGoogleMapsUrl(location: GPSLocation): string`
Get Google Maps URL for location.

#### `calculateDistance(loc1: GPSLocation, loc2: GPSLocation): number`
Calculate distance between two locations in meters.

#### `formatFileSize(bytes: number): string`
Format file size for display.

## Types

### CapturedPhoto
```typescript
interface CapturedPhoto {
  dataUrl: string;
  blob: Blob;
  width: number;
  height: number;
  size: number;
  format: string;
  location?: GPSLocation;
  timestamp: number;
}
```

### GPSLocation
```typescript
interface GPSLocation {
  latitude: number;
  longitude: number;
  accuracy: number;
  altitude?: number | null;
  altitudeAccuracy?: number | null;
  heading?: number | null;
  speed?: number | null;
  timestamp: number;
}
```

### PhotoCaptureOptions
```typescript
interface PhotoCaptureOptions {
  maxWidth?: number;
  maxHeight?: number;
  quality?: number; // 0-1
  format?: 'jpeg' | 'png' | 'webp';
  facingMode?: 'user' | 'environment';
}
```

### ImageCompressionOptions
```typescript
interface ImageCompressionOptions {
  maxWidth?: number;
  maxHeight?: number;
  quality?: number; // 0-1
  format?: 'jpeg' | 'png' | 'webp';
}
```

## Use Cases

### 1. Document Attachment with Location
Capture photos of documents (invoices, receipts, delivery notes) with GPS location for field operations.

```typescript
const attachDocument = async () => {
  const { photo, error } = await capturePhoto({
    maxWidth: 1920,
    maxHeight: 1080,
    quality: 0.8
  });

  if (photo) {
    // Upload to document management system
    await uploadDocument({
      file: photo.blob,
      location: photo.location,
      timestamp: photo.timestamp
    });
  }
};
```

### 2. Inventory Barcode Scanning
Scan product barcodes during receiving, picking, or stock counting.

```typescript
// Use BarcodeScanner component
<BarcodeScanner
  open={scannerOpen}
  onClose={() => setScannerOpen(false)}
  onScan={async (barcode) => {
    // Look up product
    const product = await searchProductByBarcode(barcode);
    if (product) {
      // Add to transaction
      addItem(product);
    }
  }}
/>
```

### 3. Field Activity Tracking
Track GPS location for delivery, field sales, or service activities.

```typescript
const trackDelivery = () => {
  const watchId = watchLocation(
    (location) => {
      // Update delivery location in real-time
      updateDeliveryLocation(deliveryId, location);
    },
    (error) => {
      console.error('Location tracking failed:', error);
    }
  );

  return () => clearLocationWatch(watchId);
};
```

### 4. Image Optimization for Upload
Compress images before uploading to reduce bandwidth and storage.

```typescript
const uploadImage = async (file: File) => {
  // Compress image
  const { blob, error } = await compressImage(file, {
    maxWidth: 1280,
    maxHeight: 720,
    quality: 0.7,
    format: 'jpeg'
  });

  if (!error) {
    // Upload compressed image
    await uploadToServer(blob);
  }
};
```

## Best Practices

1. **Always check permissions** before accessing camera or location
2. **Handle errors gracefully** and provide fallback options
3. **Compress images** before uploading to reduce bandwidth
4. **Use appropriate quality settings** based on use case
5. **Stop camera/location tracking** when not needed to save battery
6. **Provide visual feedback** during capture/scanning operations
7. **Test on actual mobile devices** for best results

## Troubleshooting

### Camera not working
- Check browser permissions
- Ensure HTTPS connection (required for camera access)
- Try different browser
- Check if camera is being used by another app

### Location not accurate
- Enable high accuracy mode
- Wait for GPS signal to stabilize
- Check device location settings
- Move to open area for better signal

### Image compression too aggressive
- Increase quality setting (0.8-0.9 recommended)
- Increase maxWidth/maxHeight
- Use PNG format for images with text

### Barcode scanning not working
- Ensure good lighting
- Hold camera steady
- Position barcode within frame
- Try manual entry as fallback

## Examples

See `/app/examples/camera/page.tsx` for a comprehensive demonstration of all camera features.

## Requirements Fulfilled

- **13.4**: Barcode scanning with device camera
- **13.5**: GPS location capture for field activities
- **13.6**: Photo capture for document attachments

## Related Documentation

- [Barcode Integration](../../BARCODE_INTEGRATION_README.md)
- [Document Management](./DOCUMENT_SERVICE_README.md)
- [PWA Implementation](../../PWA_IMPLEMENTATION_README.md)
