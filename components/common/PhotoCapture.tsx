'use client';

import React, { useState, useRef, useEffect } from 'react';
import {
  Box,
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Typography,
  Alert,
  IconButton,
  Stack,
  Chip,
  Paper,
  CircularProgress
} from '@mui/material';
import {
  CameraAlt,
  Close,
  FlipCameraAndroid,
  FlashlightOn,
  FlashlightOff,
  MyLocation,
  Check,
  Refresh,
  Image as ImageIcon
} from '@mui/icons-material';
import Webcam from 'react-webcam';
import {
  capturePhoto,
  compressImage,
  getCurrentLocation,
  formatLocation,
  formatFileSize,
  type CapturedPhoto,
  type GPSLocation,
  type PhotoCaptureOptions
} from '@/lib/services/camera';

interface PhotoCaptureProps {
  open: boolean;
  onClose: () => void;
  onCapture: (photo: CapturedPhoto) => void;
  title?: string;
  captureLocation?: boolean;
  compressionOptions?: {
    maxWidth?: number;
    maxHeight?: number;
    quality?: number;
  };
}

export default function PhotoCapture({
  open,
  onClose,
  onCapture,
  title = 'Capture Photo',
  captureLocation = true,
  compressionOptions = {}
}: PhotoCaptureProps) {
  const [capturing, setCapturing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [capturedImage, setCapturedImage] = useState<CapturedPhoto | null>(null);
  const [location, setLocation] = useState<GPSLocation | null>(null);
  const [loadingLocation, setLoadingLocation] = useState(false);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('environment');
  const [torchEnabled, setTorchEnabled] = useState(false);
  
  const webcamRef = useRef<Webcam>(null);

  useEffect(() => {
    if (open && captureLocation) {
      fetchLocation();
    }
  }, [open, captureLocation]);

  useEffect(() => {
    // Clean up torch when dialog closes
    if (!open && torchEnabled) {
      setTorchEnabled(false);
    }
  }, [open]);

  const fetchLocation = async () => {
    setLoadingLocation(true);
    const { location: gpsLocation, error: locationError } = await getCurrentLocation();
    
    if (gpsLocation) {
      setLocation(gpsLocation);
    } else if (locationError) {
      console.warn('Location error:', locationError);
    }
    
    setLoadingLocation(false);
  };

  const handleCapture = async () => {
    if (!webcamRef.current) return;

    setCapturing(true);
    setError(null);

    try {
      const imageSrc = webcamRef.current.getScreenshot();
      if (!imageSrc) {
        throw new Error('Failed to capture image');
      }

      // Convert data URL to blob
      const response = await fetch(imageSrc);
      const blob = await response.blob();

      // Compress image
      const { blob: compressedBlob, dataUrl, error: compressionError } = await compressImage(
        blob,
        {
          maxWidth: compressionOptions.maxWidth || 1920,
          maxHeight: compressionOptions.maxHeight || 1080,
          quality: compressionOptions.quality || 0.8,
          format: 'jpeg'
        }
      );

      if (compressionError) {
        throw new Error(compressionError);
      }

      // Get image dimensions
      const img = new Image();
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = reject;
        img.src = dataUrl;
      });

      const photo: CapturedPhoto = {
        dataUrl,
        blob: compressedBlob,
        width: img.width,
        height: img.height,
        size: compressedBlob.size,
        format: 'jpeg',
        location: location || undefined,
        timestamp: Date.now()
      };

      setCapturedImage(photo);
      
      // Vibrate if supported
      if (navigator.vibrate) {
        navigator.vibrate(100);
      }
    } catch (err) {
      console.error('Error capturing photo:', err);
      setError(err instanceof Error ? err.message : 'Failed to capture photo');
    } finally {
      setCapturing(false);
    }
  };

  const handleRetake = () => {
    setCapturedImage(null);
    setError(null);
  };

  const handleConfirm = () => {
    if (capturedImage) {
      onCapture(capturedImage);
      handleClose();
    }
  };

  const handleClose = () => {
    setCapturedImage(null);
    setError(null);
    setLocation(null);
    setTorchEnabled(false);
    onClose();
  };

  const toggleCamera = () => {
    setFacingMode(prev => prev === 'user' ? 'environment' : 'user');
  };

  const toggleTorch = async () => {
    try {
      const stream = webcamRef.current?.stream;
      if (stream) {
        const track = stream.getVideoTracks()[0];
        const capabilities = track.getCapabilities() as any;
        
        if (capabilities.torch) {
          await track.applyConstraints({
            advanced: [{ torch: !torchEnabled } as any]
          });
          setTorchEnabled(!torchEnabled);
        } else {
          setError('Flashlight not supported on this device');
          setTimeout(() => setError(null), 3000);
        }
      }
    } catch (err) {
      console.error('Error toggling torch:', err);
      setError('Failed to toggle flashlight');
      setTimeout(() => setError(null), 3000);
    }
  };

  const videoConstraints = {
    facingMode,
    width: { ideal: 1920 },
    height: { ideal: 1080 }
  };

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      maxWidth="md"
      fullWidth
      PaperProps={{
        sx: {
          bgcolor: 'background.paper',
          backgroundImage: 'none'
        }
      }}
    >
      <DialogTitle>
        <Box display="flex" alignItems="center" justifyContent="space-between">
          <Typography variant="h6">{title}</Typography>
          <IconButton onClick={handleClose} size="small">
            <Close />
          </IconButton>
        </Box>
      </DialogTitle>

      <DialogContent>
        {error && (
          <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>
            {error}
          </Alert>
        )}

        {!capturedImage ? (
          <Box>
            {/* Camera view */}
            <Box
              sx={{
                position: 'relative',
                width: '100%',
                aspectRatio: '4/3',
                bgcolor: 'black',
                borderRadius: 1,
                overflow: 'hidden',
                mb: 2
              }}
            >
              <Webcam
                ref={webcamRef}
                audio={false}
                screenshotFormat="image/jpeg"
                videoConstraints={videoConstraints}
                style={{
                  width: '100%',
                  height: '100%',
                  objectFit: 'cover'
                }}
                onUserMediaError={(err) => {
                  console.error('Camera error:', err);
                  setError('Failed to access camera. Please check permissions.');
                }}
              />

              {/* Camera controls */}
              <Box
                sx={{
                  position: 'absolute',
                  bottom: 16,
                  left: '50%',
                  transform: 'translateX(-50%)',
                  display: 'flex',
                  gap: 2,
                  alignItems: 'center'
                }}
              >
                <IconButton
                  onClick={toggleCamera}
                  sx={{
                    bgcolor: 'rgba(0, 0, 0, 0.5)',
                    color: 'white',
                    '&:hover': { bgcolor: 'rgba(0, 0, 0, 0.7)' }
                  }}
                >
                  <FlipCameraAndroid />
                </IconButton>

                <IconButton
                  onClick={handleCapture}
                  disabled={capturing}
                  sx={{
                    bgcolor: 'primary.main',
                    color: 'white',
                    width: 64,
                    height: 64,
                    '&:hover': { bgcolor: 'primary.dark' },
                    '&:disabled': { bgcolor: 'action.disabledBackground' }
                  }}
                >
                  {capturing ? <CircularProgress size={24} color="inherit" /> : <CameraAlt />}
                </IconButton>

                <IconButton
                  onClick={toggleTorch}
                  sx={{
                    bgcolor: 'rgba(0, 0, 0, 0.5)',
                    color: torchEnabled ? 'primary.main' : 'white',
                    '&:hover': { bgcolor: 'rgba(0, 0, 0, 0.7)' }
                  }}
                >
                  {torchEnabled ? <FlashlightOn /> : <FlashlightOff />}
                </IconButton>
              </Box>
            </Box>

            {/* Location info */}
            {captureLocation && (
              <Paper variant="outlined" sx={{ p: 2 }}>
                <Stack direction="row" spacing={1} alignItems="center">
                  <MyLocation color={location ? 'success' : 'action'} />
                  <Box flex={1}>
                    <Typography variant="body2" fontWeight="medium">
                      Location
                    </Typography>
                    {loadingLocation ? (
                      <Typography variant="caption" color="text.secondary">
                        Getting location...
                      </Typography>
                    ) : location ? (
                      <Typography variant="caption" color="text.secondary">
                        {formatLocation(location)} (±{Math.round(location.accuracy)}m)
                      </Typography>
                    ) : (
                      <Typography variant="caption" color="error">
                        Location not available
                      </Typography>
                    )}
                  </Box>
                  {!loadingLocation && (
                    <IconButton size="small" onClick={fetchLocation}>
                      <Refresh fontSize="small" />
                    </IconButton>
                  )}
                </Stack>
              </Paper>
            )}
          </Box>
        ) : (
          <Box>
            {/* Preview captured image */}
            <Box
              sx={{
                position: 'relative',
                width: '100%',
                aspectRatio: '4/3',
                bgcolor: 'black',
                borderRadius: 1,
                overflow: 'hidden',
                mb: 2
              }}
            >
              <img
                src={capturedImage.dataUrl}
                alt="Captured"
                style={{
                  width: '100%',
                  height: '100%',
                  objectFit: 'contain'
                }}
              />
            </Box>

            {/* Image info */}
            <Stack spacing={1}>
              <Stack direction="row" spacing={1} flexWrap="wrap">
                <Chip
                  icon={<ImageIcon />}
                  label={`${capturedImage.width} × ${capturedImage.height}`}
                  size="small"
                  variant="outlined"
                />
                <Chip
                  label={formatFileSize(capturedImage.size)}
                  size="small"
                  variant="outlined"
                />
                {capturedImage.location && (
                  <Chip
                    icon={<MyLocation />}
                    label="Location captured"
                    size="small"
                    color="success"
                    variant="outlined"
                  />
                )}
              </Stack>

              {capturedImage.location && (
                <Paper variant="outlined" sx={{ p: 1.5 }}>
                  <Typography variant="caption" color="text.secondary" display="block">
                    Location: {formatLocation(capturedImage.location)}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Accuracy: ±{Math.round(capturedImage.location.accuracy)}m
                  </Typography>
                </Paper>
              )}
            </Stack>
          </Box>
        )}
      </DialogContent>

      <DialogActions>
        {!capturedImage ? (
          <Button onClick={handleClose}>Cancel</Button>
        ) : (
          <>
            <Button onClick={handleRetake} startIcon={<Refresh />}>
              Retake
            </Button>
            <Button
              onClick={handleConfirm}
              variant="contained"
              startIcon={<Check />}
            >
              Use Photo
            </Button>
          </>
        )}
      </DialogActions>
    </Dialog>
  );
}
