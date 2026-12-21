'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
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
import { BrowserMultiFormatReader, NotFoundException, Result, Exception } from '@zxing/library';

interface BarcodeScannerProps {
  open: boolean;
  onClose: () => void;
  onScan: (barcode: string) => void;
  title?: string;
  allowManualEntry?: boolean;
}

/**
 * Live barcode scanner.
 *
 * WHY THIS WAS REWRITTEN
 *
 * The previous version screenshotted the webcam every 500ms and ran
 * `decodeFromImageElement` on each still. That decodes far worse than ZXing's native
 * video decoder — a still frame is often motion-blurred or mid-focus — and the
 * setInterval could stack calls when a decode ran longer than its period, so in
 * practice it almost never auto-detected a barcode.
 *
 * This uses `decodeFromConstraints`, ZXing's continuous decoder that reads directly
 * from a live <video> element and fires a callback the instant it recognises a code.
 * That is the path the library is built around. react-webcam is dropped; we own the
 * <video> element so torch and camera-flip can act on its MediaStream directly.
 */
export default function BarcodeScanner({
  open,
  onClose,
  onScan,
  title = 'Scan Barcode',
  allowManualEntry = true
}: BarcodeScannerProps) {
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [manualEntry, setManualEntry] = useState(false);
  const [manualCode, setManualCode] = useState('');
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('environment');
  const [torchEnabled, setTorchEnabled] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const readerRef = useRef<BrowserMultiFormatReader | null>(null);
  // Guards against a decode callback firing twice for the same session (the continuous
  // decoder can emit rapid repeats) and against acting after the dialog has closed.
  const handledRef = useRef(false);

  const stopScanning = useCallback(() => {
    if (readerRef.current) {
      readerRef.current.reset(); // stops the decode loop and releases the camera stream
      readerRef.current = null;
    }
  }, []);

  const startScanning = useCallback(async () => {
    if (manualEntry) return;
    setError(null);
    setReady(false);
    handledRef.current = false;

    const video = videoRef.current;
    if (!video) return;

    const reader = new BrowserMultiFormatReader();
    readerRef.current = reader;

    try {
      await reader.decodeFromConstraints(
        { audio: false, video: { facingMode } },
        video,
        // The callback runs once per frame. `result` is only defined on a successful
        // read; the declared type says Result but at runtime it is undefined otherwise.
        (result: Result | undefined, err?: Exception) => {
          // A stream is attached by now, so the frame is live.
          setReady(true);

          if (result && !handledRef.current) {
            handledRef.current = true;
            const code = result.getText();

            if (navigator.vibrate) navigator.vibrate(200);

            // Stop the camera before bubbling up so the stream is released even if the
            // parent unmounts this dialog synchronously.
            stopScanning();
            onScan(code);
            handleCloseInternal();
            return;
          }

          // NotFoundException fires on every frame without a barcode — normal, ignore.
          if (err && !(err instanceof NotFoundException)) {
            // Real decode errors (checksum/format) are also per-frame noise here;
            // only log unexpected ones.
            // eslint-disable-next-line no-console
            console.debug('Barcode decode frame error:', err);
          }
        }
      );
    } catch (err: any) {
      console.error('Camera error:', err);
      if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
        setError('Camera permission was denied. Allow camera access and try again.');
      } else if (err?.name === 'NotFoundError' || err?.name === 'OverconstrainedError') {
        setError('No suitable camera was found on this device.');
      } else {
        setError('Failed to start the camera. Check that no other app is using it.');
      }
    }
  }, [facingMode, manualEntry, onScan, stopScanning]);

  // Restart the decoder whenever the dialog opens or the camera is flipped.
  useEffect(() => {
    if (open && !manualEntry) {
      startScanning();
    } else {
      stopScanning();
    }
    return () => {
      stopScanning();
    };
  }, [open, facingMode, manualEntry, startScanning, stopScanning]);

  const handleCloseInternal = () => {
    stopScanning();
    setManualEntry(false);
    setManualCode('');
    setTorchEnabled(false);
    setError(null);
    onClose();
  };

  const handleManualSubmit = () => {
    if (manualCode.trim()) {
      stopScanning();
      onScan(manualCode.trim());
      handleCloseInternal();
    }
  };

  const toggleCamera = () => {
    setFacingMode(prev => (prev === 'user' ? 'environment' : 'user'));
  };

  const toggleTorch = async () => {
    try {
      const stream = videoRef.current?.srcObject as MediaStream | null;
      const track = stream?.getVideoTracks()[0];
      if (!track) return;

      const capabilities = track.getCapabilities() as any;
      if (!capabilities?.torch) {
        setError('Flashlight is not supported on this camera.');
        return;
      }

      await track.applyConstraints({ advanced: [{ torch: !torchEnabled } as any] });
      setTorchEnabled(!torchEnabled);
    } catch (err) {
      console.error('Error toggling torch:', err);
      setError('Failed to toggle the flashlight.');
    }
  };

  return (
    <Dialog
      open={open}
      onClose={handleCloseInternal}
      maxWidth="sm"
      fullWidth
      PaperProps={{ sx: { bgcolor: 'background.paper', backgroundImage: 'none' } }}
    >
      <DialogTitle>
        <Box display="flex" alignItems="center" justifyContent="space-between">
          <Typography variant="h6">{title}</Typography>
          <IconButton onClick={handleCloseInternal} size="small" aria-label="Close scanner">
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
              {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
              <video
                ref={videoRef}
                muted
                playsInline
                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
              />

              {/* Scanning overlay */}
              {ready && !error && (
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
                    pointerEvents: 'none',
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
                  aria-label="Switch camera"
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
                  aria-label="Toggle flashlight"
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
              {error
                ? 'Camera unavailable'
                : ready
                  ? 'Position the barcode within the frame'
                  : 'Starting camera…'}
            </Typography>

            {allowManualEntry && (
              <Button fullWidth variant="outlined" onClick={() => setManualEntry(true)}>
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
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleManualSubmit();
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
              }}
              startIcon={<CameraAlt />}
            >
              Use Camera Instead
            </Button>
          </Stack>
        )}
      </DialogContent>

      <DialogActions>
        <Button onClick={handleCloseInternal}>Cancel</Button>
        {manualEntry && (
          <Button onClick={handleManualSubmit} variant="contained" disabled={!manualCode.trim()}>
            Submit
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}
