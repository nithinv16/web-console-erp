// @ts-nocheck
'use client';

import React, { useState } from 'react';
import {
  Container,
  Typography,
  Box,
  Paper,
  Stack,
  Button,
  Grid,
  Card,
  CardContent,
  CardActions,
  Divider,
  Alert,
  Chip
} from '@mui/material';
import {
  CameraAlt,
  QrCodeScanner,
  CompressOutlined,
  MyLocation,
  Image as ImageIcon
} from '@mui/icons-material';
import BarcodeScanner from '@/components/barcode/BarcodeScanner';
import PhotoCapture from '@/components/common/PhotoCapture';
import ImageCompressor from '@/components/common/ImageCompressor';
import LocationTracker from '@/components/common/LocationTracker';
import {
  checkPermissions,
  formatFileSize,
  type CapturedPhoto,
  type GPSLocation
} from '@/lib/services/camera';

export default function CameraExamplesPage() {
  const [barcodeScannerOpen, setBarcodeScannerOpen] = useState(false);
  const [photoCaptureOpen, setPhotoCaptureOpen] = useState(false);
  const [imageCompressorOpen, setImageCompressorOpen] = useState(false);
  const [scannedBarcode, setScannedBarcode] = useState<string>('');
  const [capturedPhoto, setCapturedPhoto] = useState<CapturedPhoto | null>(null);
  const [compressedImage, setCompressedImage] = useState<{ blob: Blob; dataUrl: string } | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [currentLocation, setCurrentLocation] = useState<GPSLocation | null>(null);
  const [permissions, setPermissions] = useState<{ camera: boolean; geolocation: boolean }>({
    camera: false,
    geolocation: false
  });

  React.useEffect(() => {
    checkCameraPermissions();
  }, []);

  const checkCameraPermissions = async () => {
    const perms = await checkPermissions();
    setPermissions(perms);
  };

  const handleBarcodeScanned = (barcode: string) => {
    setScannedBarcode(barcode);
    console.log('Scanned barcode:', barcode);
  };

  const handlePhotoCapture = (photo: CapturedPhoto) => {
    setCapturedPhoto(photo);
    console.log('Captured photo:', {
      size: photo.size,
      dimensions: `${photo.width}x${photo.height}`,
      location: photo.location
    });
  };

  const handleImageCompress = (blob: Blob, dataUrl: string) => {
    setCompressedImage({ blob, dataUrl });
    console.log('Compressed image:', {
      size: blob.size,
      type: blob.type
    });
  };

  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      setSelectedFile(file);
      setImageCompressorOpen(true);
    }
  };

  return (
    <Container maxWidth="lg" sx={{ py: 4 }}>
      <Box mb={4}>
        <Typography variant="h4" gutterBottom>
          Mobile Camera Integration
        </Typography>
        <Typography variant="body1" color="text.secondary">
          Comprehensive camera features including barcode scanning, photo capture, image compression, and GPS location tracking.
        </Typography>
      </Box>

      {/* Permissions status */}
      <Alert
        severity={permissions.camera && permissions.geolocation ? 'success' : 'warning'}
        sx={{ mb: 3 }}
        action={
          <Button size="small" onClick={checkCameraPermissions}>
            Check Again
          </Button>
        }
      >
        <Stack direction="row" spacing={1} alignItems="center">
          <Typography variant="body2">Permissions:</Typography>
          <Chip
            label="Camera"
            size="small"
            color={permissions.camera ? 'success' : 'default'}
            variant={permissions.camera ? 'filled' : 'outlined'}
          />
          <Chip
            label="Location"
            size="small"
            color={permissions.geolocation ? 'success' : 'default'}
            variant={permissions.geolocation ? 'filled' : 'outlined'}
          />
        </Stack>
      </Alert>

      <Grid container spacing={3}>
        {/* Barcode Scanner */}
        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Stack spacing={2}>
                <Box display="flex" alignItems="center" gap={1}>
                  <QrCodeScanner color="primary" />
                  <Typography variant="h6">Barcode Scanner</Typography>
                </Box>
                <Typography variant="body2" color="text.secondary">
                  Scan barcodes and QR codes using device camera for inventory operations.
                </Typography>
                {scannedBarcode && (
                  <Paper variant="outlined" sx={{ p: 2, bgcolor: 'success.50' }}>
                    <Typography variant="caption" color="text.secondary" display="block">
                      Last Scanned:
                    </Typography>
                    <Typography variant="body1" fontFamily="monospace">
                      {scannedBarcode}
                    </Typography>
                  </Paper>
                )}
              </Stack>
            </CardContent>
            <CardActions>
              <Button
                variant="contained"
                startIcon={<QrCodeScanner />}
                onClick={() => setBarcodeScannerOpen(true)}
                fullWidth
              >
                Scan Barcode
              </Button>
            </CardActions>
          </Card>
        </Grid>

        {/* Photo Capture */}
        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Stack spacing={2}>
                <Box display="flex" alignItems="center" gap={1}>
                  <CameraAlt color="primary" />
                  <Typography variant="h6">Photo Capture</Typography>
                </Box>
                <Typography variant="body2" color="text.secondary">
                  Capture photos for documents with automatic GPS location tagging.
                </Typography>
                {capturedPhoto && (
                  <Paper variant="outlined" sx={{ p: 1 }}>
                    <img
                      src={capturedPhoto.dataUrl}
                      alt="Captured"
                      style={{
                        width: '100%',
                        height: 150,
                        objectFit: 'cover',
                        borderRadius: 4
                      }}
                    />
                    <Stack direction="row" spacing={1} mt={1} flexWrap="wrap">
                      <Chip
                        label={`${capturedPhoto.width}×${capturedPhoto.height}`}
                        size="small"
                        icon={<ImageIcon />}
                      />
                      <Chip
                        label={formatFileSize(capturedPhoto.size)}
                        size="small"
                      />
                      {capturedPhoto.location && (
                        <Chip
                          label="GPS"
                          size="small"
                          color="success"
                          icon={<MyLocation />}
                        />
                      )}
                    </Stack>
                  </Paper>
                )}
              </Stack>
            </CardContent>
            <CardActions>
              <Button
                variant="contained"
                startIcon={<CameraAlt />}
                onClick={() => setPhotoCaptureOpen(true)}
                fullWidth
              >
                Capture Photo
              </Button>
            </CardActions>
          </Card>
        </Grid>

        {/* Image Compressor */}
        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Stack spacing={2}>
                <Box display="flex" alignItems="center" gap={1}>
                  <CompressOutlined color="primary" />
                  <Typography variant="h6">Image Compressor</Typography>
                </Box>
                <Typography variant="body2" color="text.secondary">
                  Compress images to reduce file size while maintaining quality.
                </Typography>
                {compressedImage && (
                  <Paper variant="outlined" sx={{ p: 1 }}>
                    <img
                      src={compressedImage.dataUrl}
                      alt="Compressed"
                      style={{
                        width: '100%',
                        height: 150,
                        objectFit: 'cover',
                        borderRadius: 4
                      }}
                    />
                    <Stack direction="row" spacing={1} mt={1}>
                      <Chip
                        label={formatFileSize(compressedImage.blob.size)}
                        size="small"
                        color="success"
                      />
                      <Chip
                        label={compressedImage.blob.type}
                        size="small"
                      />
                    </Stack>
                  </Paper>
                )}
              </Stack>
            </CardContent>
            <CardActions>
              <Button
                variant="contained"
                component="label"
                startIcon={<CompressOutlined />}
                fullWidth
              >
                Select Image
                <input
                  type="file"
                  hidden
                  accept="image/*"
                  onChange={handleFileSelect}
                />
              </Button>
            </CardActions>
          </Card>
        </Grid>

        {/* GPS Location Tracker */}
        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Stack spacing={2}>
                <Box display="flex" alignItems="center" gap={1}>
                  <MyLocation color="primary" />
                  <Typography variant="h6">GPS Location</Typography>
                </Box>
                <Typography variant="body2" color="text.secondary">
                  Track GPS location for field activities and document attachments.
                </Typography>
                <LocationTracker
                  onLocationChange={setCurrentLocation}
                  showMap={true}
                  continuous={false}
                />
              </Stack>
            </CardContent>
          </Card>
        </Grid>

        {/* Features Overview */}
        <Grid item xs={12}>
          <Paper sx={{ p: 3 }}>
            <Typography variant="h6" gutterBottom>
              Features Overview
            </Typography>
            <Divider sx={{ my: 2 }} />
            <Grid container spacing={2}>
              <Grid item xs={12} sm={6} md={3}>
                <Stack spacing={1}>
                  <Typography variant="subtitle2" color="primary">
                    Barcode Scanning
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    • Camera-based scanning
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    • Multiple format support
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    • Manual entry fallback
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    • Flashlight control
                  </Typography>
                </Stack>
              </Grid>
              <Grid item xs={12} sm={6} md={3}>
                <Stack spacing={1}>
                  <Typography variant="subtitle2" color="primary">
                    Photo Capture
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    • High-quality capture
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    • Auto compression
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    • GPS tagging
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    • Camera switching
                  </Typography>
                </Stack>
              </Grid>
              <Grid item xs={12} sm={6} md={3}>
                <Stack spacing={1}>
                  <Typography variant="subtitle2" color="primary">
                    Image Compression
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    • Adjustable quality
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    • Size presets
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    • Format conversion
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    • Real-time preview
                  </Typography>
                </Stack>
              </Grid>
              <Grid item xs={12} sm={6} md={3}>
                <Stack spacing={1}>
                  <Typography variant="subtitle2" color="primary">
                    GPS Location
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    • High accuracy
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    • Continuous tracking
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    • Map integration
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    • Altitude & speed
                  </Typography>
                </Stack>
              </Grid>
            </Grid>
          </Paper>
        </Grid>
      </Grid>

      {/* Dialogs */}
      <BarcodeScanner
        open={barcodeScannerOpen}
        onClose={() => setBarcodeScannerOpen(false)}
        onScan={handleBarcodeScanned}
      />

      <PhotoCapture
        open={photoCaptureOpen}
        onClose={() => setPhotoCaptureOpen(false)}
        onCapture={handlePhotoCapture}
        captureLocation={true}
      />

      {selectedFile && (
        <ImageCompressor
          open={imageCompressorOpen}
          onClose={() => {
            setImageCompressorOpen(false);
            setSelectedFile(null);
          }}
          onCompress={handleImageCompress}
          file={selectedFile}
        />
      )}
    </Container>
  );
}
