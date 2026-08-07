# Photo Capture Quick Start Guide

## Overview

The photo capture feature allows field sales representatives and delivery personnel to capture photos of customers, shops, orders, products, and deliveries. Photos are stored locally and synced to the server when an internet connection is available.

## Features

- **Camera Integration**: Capture photos using device camera
- **Gallery Selection**: Choose existing photos from gallery
- **Offline Support**: Photos stored locally and synced later
- **Location Tagging**: Optional GPS coordinates for each photo
- **Photo Types**: Customer, shop, order, product, delivery
- **Compression**: Automatic image compression for faster uploads
- **Sync Status**: Track which photos are pending upload

## Usage

### Using the Photo Capture Screen

```typescript
import PhotoCaptureScreen from './src/screens/PhotoCaptureScreen';

// Navigate to photo capture screen
navigation.navigate('PhotoCapture', {
  type: 'customer', // or 'shop', 'order', 'product', 'delivery'
  relatedId: customerId,
  relatedName: 'ABC Store',
});
```

### Using the Inline Photo Capture Component

```typescript
import PhotoCapture from './src/components/PhotoCapture';

function OrderForm() {
  const [photos, setPhotos] = useState<PhotoMetadata[]>([]);

  return (
    <View>
      <PhotoCapture
        type="order"
        relatedId={orderId}
        maxPhotos={5}
        onPhotosChange={setPhotos}
        includeLocation={true}
        quality={0.7}
      />
    </View>
  );
}
```

### Using the Camera Service Directly

```typescript
import { cameraService } from './src/services/cameraService';

// Capture photo
const photo = await cameraService.capturePhoto({
  type: 'customer',
  relatedId: customerId,
  notes: 'Customer photo for verification',
  includeLocation: true,
  quality: 0.7,
});

// Pick from gallery
const photo = await cameraService.pickFromGallery({
  type: 'shop',
  relatedId: customerId,
  notes: 'Shop exterior',
});

// Get photos
const photos = await cameraService.getPhotos('customer', customerId);

// Delete photo
await cameraService.deletePhoto(photoId);
```

## Photo Types

### Customer Photos
- Purpose: Customer identification and verification
- Use case: Capture customer photo during first visit
- Location: Usually included

### Shop Photos
- Purpose: Document shop exterior and interior
- Use case: Capture shop photos during visit
- Location: Usually included

### Order Photos
- Purpose: Document products being ordered
- Use case: Capture product photos during order creation
- Location: Optional

### Product Photos
- Purpose: Product catalog and documentation
- Use case: Capture product photos for catalog
- Location: Optional

### Delivery Photos
- Purpose: Proof of delivery
- Use case: Capture delivery confirmation photos
- Location: Required

## Permissions

The app requires the following permissions:

### Android (android/app/src/main/AndroidManifest.xml)
```xml
<uses-permission android:name="android.permission.CAMERA" />
<uses-permission android:name="android.permission.READ_EXTERNAL_STORAGE" />
<uses-permission android:name="android.permission.WRITE_EXTERNAL_STORAGE" />
```

### iOS (ios/YourApp/Info.plist)
```xml
<key>NSCameraUsageDescription</key>
<string>We need camera access to capture photos</string>
<key>NSPhotoLibraryUsageDescription</key>
<string>We need photo library access to select photos</string>
```

## Configuration

### Photo Quality Settings

```typescript
// High quality (larger file size)
quality: 1.0

// Medium quality (balanced)
quality: 0.7

// Low quality (smaller file size)
quality: 0.5
```

### Maximum Photo Dimensions

```typescript
maxWidth: 1920,  // Full HD width
maxHeight: 1080, // Full HD height
```

### Storage Location

Photos are stored in:
```
{FileSystem.documentDirectory}photos/
```

## Sync Process

1. **Capture**: Photo captured and saved locally
2. **Queue**: Added to sync queue automatically
3. **Upload**: Uploaded to server when online
4. **Confirm**: Server confirms receipt
5. **Update**: Local sync status updated to 'synced'

### Manual Sync

```typescript
import { syncService } from './src/services/syncService';

// Sync all pending photos
await syncService.syncAll();

// Get sync status
const status = await syncService.getSyncStatus();
console.log(`Pending photos: ${status.pendingPhotos}`);
```

## Storage Management

### Check Storage Usage

```typescript
const totalSize = await cameraService.getTotalStorageUsed();
console.log(`Total storage: ${(totalSize / 1024 / 1024).toFixed(2)} MB`);
```

### Clean Up Old Photos

```typescript
// Delete synced photos older than 30 days
const deletedCount = await cameraService.cleanupOldPhotos(30);
console.log(`Deleted ${deletedCount} old photos`);
```

## Best Practices

### 1. Request Permissions Early
```typescript
useEffect(() => {
  cameraService.requestCameraPermission();
  cameraService.requestMediaLibraryPermission();
}, []);
```

### 2. Handle Permission Denials
```typescript
const hasPermission = await cameraService.hasCameraPermission();
if (!hasPermission) {
  Alert.alert(
    'Permission Required',
    'Camera permission is required to capture photos',
    [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Open Settings', onPress: () => Linking.openSettings() },
    ]
  );
}
```

### 3. Compress Photos Before Upload
```typescript
const compressedPath = await cameraService.compressPhoto(
  photo.localPath,
  0.7 // quality
);
```

### 4. Show Sync Status to Users
```typescript
<Chip
  icon={photo.syncStatus === 'pending' ? 'cloud-upload' : 'check'}
  style={photo.syncStatus === 'pending' ? styles.pending : styles.synced}
>
  {photo.syncStatus === 'pending' ? 'Pending' : 'Synced'}
</Chip>
```

### 5. Handle Offline Scenarios
```typescript
// Photos are automatically queued for sync
// No special handling needed - just capture as normal
const photo = await cameraService.capturePhoto(options);

// Sync will happen automatically when online
```

## Troubleshooting

### Camera Not Working
- Check permissions in device settings
- Ensure camera is not being used by another app
- Restart the app

### Photos Not Syncing
- Check internet connection
- Check sync queue: `await syncService.getSyncStatus()`
- Manually trigger sync: `await syncService.syncAll()`

### Storage Full
- Clean up old photos: `await cameraService.cleanupOldPhotos(30)`
- Reduce photo quality in settings
- Delete unnecessary photos

### Poor Photo Quality
- Increase quality setting (0.7 → 0.9)
- Increase max dimensions
- Ensure good lighting when capturing

## API Endpoints

The mobile app uploads photos to the following endpoint:

```
POST /api/mobile/photos
Content-Type: multipart/form-data

{
  id: string,
  type: 'customer' | 'shop' | 'order' | 'product' | 'delivery',
  relatedId: string,
  photo: File,
  timestamp: string,
  latitude?: number,
  longitude?: number,
  notes?: string
}
```

## Testing

### Test Photo Capture
```typescript
// Test camera capture
const photo = await cameraService.capturePhoto({
  type: 'customer',
  relatedId: 'test-customer-123',
  notes: 'Test photo',
});

console.log('Photo captured:', photo);
```

### Test Gallery Selection
```typescript
// Test gallery picker
const photo = await cameraService.pickFromGallery({
  type: 'shop',
  relatedId: 'test-customer-123',
});

console.log('Photo selected:', photo);
```

### Test Photo Retrieval
```typescript
// Get all photos for a customer
const photos = await cameraService.getPhotos('customer', 'test-customer-123');
console.log(`Found ${photos.length} photos`);
```

## Performance Considerations

- Photos are compressed automatically (default 70% quality)
- Maximum dimensions enforced (1920x1080)
- Thumbnails generated for list views
- Lazy loading for photo grids
- Background sync to avoid blocking UI

## Security

- Photos stored in app-specific directory
- Encrypted at rest (device encryption)
- HTTPS required for uploads
- JWT authentication for API calls
- Photos deleted from device after successful sync (optional)

## Next Steps

- Implement photo viewer with zoom/pan
- Add photo editing capabilities (crop, rotate)
- Implement photo annotations
- Add batch photo upload
- Implement photo search and filtering

## Support

For issues or questions, contact the development team.
