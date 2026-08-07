# Mobile Camera Integration - Quick Start Guide

## Overview

The Mobile Camera Integration provides comprehensive camera functionality for mobile devices including barcode scanning, photo capture, image compression, and GPS location tracking.

## Features

✅ **Barcode Scanning** - Scan barcodes and QR codes with device camera  
✅ **Photo Capture** - Capture high-quality photos with GPS tagging  
✅ **Image Compression** - Reduce image file sizes while maintaining quality  
✅ **GPS Location** - Track location for field activities  

## Quick Start

### 1. Check Permissions

```typescript
import { checkPermissions } from '@/lib/services/camera';

const permissions = await checkPermissions();
console.log('Camera:', permissions.camera);
console.log('Location:', permissions.geolocation);
```

### 2. Capture Photo

```typescript
import PhotoCapture from '@/components/common/PhotoCapture';

<PhotoCapture
  open={open}
  onClose={() => setOpen(false)}
  onCapture={(photo) => {
    // photo.blob - Upload to server
    // photo.location - GPS coordinates
    console.log('Photo captured:', photo);
  }}
  captureLocation={true}
/>
```

### 3. Scan Barcode

```typescript
import BarcodeScanner from '@/components/barcode/BarcodeScanner';

<BarcodeScanner
  open={open}
  onClose={() => setOpen(false)}
  onScan={(barcode) => {
    console.log('Scanned:', barcode);
    // Look up product by barcode
  }}
/>
```

### 4. Compress Image

```typescript
import ImageCompressor from '@/components/common/ImageCompressor';

<ImageCompressor
  open={open}
  onClose={() => setOpen(false)}
  onCompress={(blob, dataUrl) => {
    console.log('Compressed size:', blob.size);
    // Upload compressed image
  }}
  file={selectedFile}
/>
```

### 5. Track Location

```typescript
import LocationTracker from '@/components/common/LocationTracker';

<LocationTracker
  onLocationChange={(location) => {
    if (location) {
      console.log('Lat:', location.latitude);
      console.log('Lng:', location.longitude);
    }
  }}
  autoStart={true}
  continuous={false}
/>
```

## Common Use Cases

### Document Attachment

Capture photos of documents with GPS location:

```typescript
const [photoCaptureOpen, setPhotoCaptureOpen] = useState(false);

const handlePhotoCapture = async (photo: CapturedPhoto) => {
  // Upload to document management
  const formData = new FormData();
  formData.append('file', photo.blob, 'document.jpg');
  formData.append('latitude', photo.location?.latitude.toString() || '');
  formData.append('longitude', photo.location?.longitude.toString() || '');
  
  await fetch('/api/documents/upload', {
    method: 'POST',
    body: formData
  });
};

<Button onClick={() => setPhotoCaptureOpen(true)}>
  Attach Photo
</Button>

<PhotoCapture
  open={photoCaptureOpen}
  onClose={() => setPhotoCaptureOpen(false)}
  onCapture={handlePhotoCapture}
  captureLocation={true}
/>
```

### Inventory Scanning

Scan barcodes during receiving or picking:

```typescript
const [scannerOpen, setScannerOpen] = useState(false);

const handleBarcodeScan = async (barcode: string) => {
  // Look up product
  const { data } = await supabase
    .from('erp_products')
    .select('*')
    .eq('barcode', barcode)
    .single();
  
  if (data) {
    // Add to transaction
    addItemToTransaction(data);
  }
};

<Button onClick={() => setScannerOpen(true)}>
  Scan Item
</Button>

<BarcodeScanner
  open={scannerOpen}
  onClose={() => setScannerOpen(false)}
  onScan={handleBarcodeScan}
/>
```

### Field Activity Tracking

Track location during deliveries or field sales:

```typescript
const [currentLocation, setCurrentLocation] = useState<GPSLocation | null>(null);

useEffect(() => {
  if (currentLocation) {
    // Update delivery location
    updateDeliveryLocation(deliveryId, {
      latitude: currentLocation.latitude,
      longitude: currentLocation.longitude,
      timestamp: currentLocation.timestamp
    });
  }
}, [currentLocation]);

<LocationTracker
  onLocationChange={setCurrentLocation}
  autoStart={true}
  continuous={true}
/>
```

### Image Upload Optimization

Compress images before uploading:

```typescript
const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
  const file = event.target.files?.[0];
  if (file) {
    setSelectedFile(file);
    setCompressorOpen(true);
  }
};

const handleCompress = async (blob: Blob, dataUrl: string) => {
  // Upload compressed image
  const formData = new FormData();
  formData.append('file', blob, 'image.jpg');
  
  await fetch('/api/upload', {
    method: 'POST',
    body: formData
  });
};

<input
  type="file"
  accept="image/*"
  onChange={handleFileSelect}
  hidden
  id="file-input"
/>
<label htmlFor="file-input">
  <Button component="span">
    Select Image
  </Button>
</label>

<ImageCompressor
  open={compressorOpen}
  onClose={() => setCompressorOpen(false)}
  onCompress={handleCompress}
  file={selectedFile}
/>
```

## API Functions

### Camera Service

```typescript
import {
  capturePhoto,
  compressImage,
  getCurrentLocation,
  watchLocation,
  clearLocationWatch,
  checkPermissions,
  formatLocation,
  formatFileSize
} from '@/lib/services/camera';
```

### Key Functions

- `capturePhoto(options)` - Capture photo from camera
- `compressImage(file, options)` - Compress image file
- `getCurrentLocation(options)` - Get current GPS location
- `watchLocation(callback, errorCallback)` - Track location continuously
- `checkPermissions()` - Check camera and location permissions

## Configuration

### Photo Capture Options

```typescript
{
  maxWidth: 1920,        // Maximum width in pixels
  maxHeight: 1080,       // Maximum height in pixels
  quality: 0.8,          // Quality 0-1 (0.8 = 80%)
  format: 'jpeg',        // 'jpeg' | 'png' | 'webp'
  facingMode: 'environment' // 'user' | 'environment'
}
```

### Compression Options

```typescript
{
  maxWidth: 1280,        // Maximum width
  maxHeight: 720,        // Maximum height
  quality: 0.7,          // Quality 0-1
  format: 'jpeg'         // Output format
}
```

### Location Options

```typescript
{
  enableHighAccuracy: true,  // Use GPS for better accuracy
  timeout: 10000,            // Timeout in milliseconds
  maximumAge: 0              // Maximum age of cached position
}
```

## Browser Support

| Browser | Version | Support |
|---------|---------|---------|
| Chrome  | 90+     | ✅ Full |
| Safari  | 14+     | ✅ Full |
| Firefox | 88+     | ✅ Full |
| Edge    | 90+     | ✅ Full |

## Permissions Required

### Camera Access
Required for barcode scanning and photo capture.

**How to enable:**
1. Browser will prompt for permission
2. Allow camera access when requested
3. Check browser settings if denied

### Location Access
Required for GPS tracking features.

**How to enable:**
1. Browser will prompt for permission
2. Allow location access when requested
3. Enable location services on device

## Testing

### Test on Mobile Device

1. Open app on mobile device
2. Navigate to `/examples/camera`
3. Test each feature:
   - Barcode scanning
   - Photo capture
   - Image compression
   - GPS location

### Test Permissions

```typescript
const testPermissions = async () => {
  const perms = await checkPermissions();
  
  if (!perms.camera) {
    console.log('Camera permission denied');
  }
  
  if (!perms.geolocation) {
    console.log('Location permission denied');
  }
};
```

## Troubleshooting

### Camera Not Working

**Problem:** Camera doesn't start  
**Solution:**
- Check browser permissions
- Ensure HTTPS connection
- Try different browser
- Restart device

### Location Not Accurate

**Problem:** GPS coordinates are inaccurate  
**Solution:**
- Enable high accuracy mode
- Move to open area
- Wait for GPS to stabilize
- Check device location settings

### Image Too Large

**Problem:** Compressed image still too large  
**Solution:**
- Reduce quality setting (0.6-0.7)
- Reduce maxWidth/maxHeight
- Use JPEG format instead of PNG

### Barcode Not Scanning

**Problem:** Barcode scanner not detecting codes  
**Solution:**
- Ensure good lighting
- Hold camera steady
- Position barcode in center
- Use manual entry fallback

## Best Practices

1. ✅ Always check permissions before using camera/location
2. ✅ Compress images before uploading
3. ✅ Stop camera when not in use to save battery
4. ✅ Provide manual entry fallback for barcode scanning
5. ✅ Handle errors gracefully with user-friendly messages
6. ✅ Test on actual mobile devices
7. ✅ Use HTTPS for camera access

## Examples

See complete examples at:
- `/app/examples/camera/page.tsx` - Full demo page
- `/components/common/PhotoCapture.tsx` - Photo capture component
- `/components/common/ImageCompressor.tsx` - Image compressor
- `/components/common/LocationTracker.tsx` - GPS tracker
- `/components/barcode/BarcodeScanner.tsx` - Barcode scanner

## Related Documentation

- [Camera Service README](./lib/services/CAMERA_SERVICE_README.md)
- [Barcode Integration](./BARCODE_INTEGRATION_README.md)
- [Document Management](./DOCUMENT_MANAGEMENT_QUICK_START.md)
- [PWA Implementation](./PWA_IMPLEMENTATION_README.md)

## Requirements Fulfilled

✅ **Requirement 13.4** - Barcode scanning with device camera  
✅ **Requirement 13.5** - GPS location capture for field activities  
✅ **Requirement 13.6** - Photo capture for document attachments  

## Support

For issues or questions:
1. Check troubleshooting section
2. Review examples in `/app/examples/camera`
3. Check browser console for errors
4. Verify permissions are granted

## Next Steps

1. Test camera features on mobile device
2. Integrate with document management
3. Add to inventory operations
4. Implement in field activities
5. Configure compression settings for your needs
