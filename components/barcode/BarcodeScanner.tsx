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
  CircularProgress,
  IconButton,
  TextField,
  Stack
} from '@mui/material';
import {
  CameraAlt,
  Close,
  FlipCameraAndroid,
  FlashlightOn,
  FlashlightOff
} from '@mui/icons-material';
import Webcam from 'react-webcam';
import { BrowserMultiFormatReader, NotFoundException } from '@zxing/library';

interface BarcodeScannerProps {
  open: boolean;
  onClose: () => void;
  onScan: (barcode: string) => void;
  title?: string;
  allowManualEntry?: boolean;
}

export default function BarcodeScanner({
  open,
  onClose,
  onScan,
  title = 'Scan Barcode',
  allowManualEntry = true
}: BarcodeScannerProps) {
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [scannedCode, setScannedCode] = useState<string>('');
  const [manualEntry, setManualEntry] = useState(false);
  const [manualCode, setManualCode] = useState('');
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('environment');
  const [torchEnabled, setTorchEnabled] = useState(false);
  
  const webcamRef = useRef<Webcam>(null);
  const codeReaderRef = useRef<BrowserMultiFormatReader | null>(null);
  const scanIntervalRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (open) {
      codeReaderRef.current = new BrowserMultiFormatReader();
      startScanning();
    } else {
      stopScanning();
    }

    return () => {
      stopScanning();
    };
  }, [open, facingMode]);

  const startScanning = () => {
    setScanning(true);
    setError(null);
    setScannedCode('');

    // Start continuous scanning
    scanIntervalRef.current = setInterval(() => {
      captureAndDecode();
    }, 500); // Scan every 500ms
  };

  const stopScanning = () => {
    setScanning(false);
    
    if (scanIntervalRef.current) {
      clearInterval(scanIntervalRef.current);
      scanIntervalRef.current = null;
    }

    if (codeReaderRef.current) {
      codeReaderRef.current.reset();
    }
  };

  const captureAndDecode = async () => {
    if (!webcamRef.current || !codeReaderRef.current) return;

    try {
      const imageSrc = webcamRef.current.getScreenshot();
      if (!imageSrc) return;

      // Convert base64 to image element
      const img = new Image();
      img.src = imageSrc;

      await new Promise((resolve) => {
        img.onload = resolve;
      });

      // Decode barcode from image
      const result = await codeReaderRef.current.decodeFromImageElement(img);
      
      if (result) {
        const code = result.getText();
        setScannedCode(code);
        stopScanning();
        
        // Vibrate if supported
        if (navigator.vibrate) {
          navigator.vibrate(200);
        }
        
        // Call onScan callback
        onScan(code);
        handleClose();
      }
    } catch (err) {
      // Ignore NotFoundException - it just means no barcode was found in this frame
      if (!(err instanceof NotFoundException)) {
        console.error('Error decoding barcode:', err);
      }
    }
  };

  const handleClose = () => {
    stopScanning();
    setManualEntry(false);
    setManualCode('');
    setError(null);
    onClose();
  };

  const handleManualSubmit = () => {
    if (manualCode.trim()) {
      onScan(manualCode.trim());
      handleClose();
    }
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
        }
      }
    } catch (err) {
      console.error('Error toggling torch:', err);
      setError('Failed to toggle flashlight');
    }
  };

  const videoConstraints = {
    facingMode,
    width: { ideal: 1280 },
    height: { ideal: 720 }
  };

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      maxWidth="sm"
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

        {!manualEntry ? (
          <Box>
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
                  setScanning(false);
                }}
              />

              {/* Scanning overlay */}
              {scanning && (
                <Box
                  sx={{
                    position: 'absolute',
                    top: '50%',
                    left: '50%',
                    transform: 'translate(-50%, -50%)',
                    width: '80%',
                    height: '60%',
                    border: '2px solid',
                    borderColor: 'primary.main',
                    borderRadius: 1,
                    '&::before': {
                      content: '""',
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      right: 0,
                      height: '2px',
                      bgcolor: 'primary.main',
                      animation: 'scan 2s ease-in-out infinite'
                    },
                    '@keyframes scan': {
                      '0%, 100%': { top: 0 },
                      '50%': { top: '100%' }
                    }
                  }}
                />
              )}

              {/* Camera controls */}
              <Box
                sx={{
                  position: 'absolute',
                  bottom: 16,
                  left: '50%',
                  transform: 'translateX(-50%)',
                  display: 'flex',
                  gap: 2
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

            <Typography variant="body2" color="text.secondary" align="center" sx={{ mb: 2 }}>
              {scanning ? 'Position barcode within the frame' : 'Camera ready'}
            </Typography>

            {allowManualEntry && (
              <Button
                fullWidth
                variant="outlined"
                onClick={() => setManualEntry(true)}
              >
                Enter Barcode Manually
              </Button>
            )}
          </Box>
        ) : (
          <Stack spacing={2}>
            <TextField
              fullWidth
              label="Barcode"
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              onKeyPress={(e) => {
                if (e.key === 'Enter') {
                  handleManualSubmit();
                }
              }}
              autoFocus
              placeholder="Enter barcode number"
            />
            <Button
              fullWidth
              variant="outlined"
              onClick={() => {
                setManualEntry(false);
                setManualCode('');
                startScanning();
              }}
              startIcon={<CameraAlt />}
            >
              Use Camera Instead
            </Button>
          </Stack>
        )}
      </DialogContent>

      <DialogActions>
        <Button onClick={handleClose}>Cancel</Button>
        {manualEntry && (
          <Button
            onClick={handleManualSubmit}
            variant="contained"
            disabled={!manualCode.trim()}
          >
            Submit
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}
