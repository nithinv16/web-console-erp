'use client';

import React, { useState } from 'react';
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
  Slider,
  FormControl,
  FormLabel,
  RadioGroup,
  FormControlLabel,
  Radio,
  Paper,
  Chip,
  LinearProgress
} from '@mui/material';
import {
  Close,
  CompressOutlined,
  Image as ImageIcon,
  Check
} from '@mui/icons-material';
import {
  compressImage,
  formatFileSize,
  getImageDimensions,
  type ImageCompressionOptions
} from '@/lib/services/camera';

interface ImageCompressorProps {
  open: boolean;
  onClose: () => void;
  onCompress: (blob: Blob, dataUrl: string) => void;
  file: File | null;
  title?: string;
}

export default function ImageCompressor({
  open,
  onClose,
  onCompress,
  file,
  title = 'Compress Image'
}: ImageCompressorProps) {
  const [compressing, setCompressing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [quality, setQuality] = useState(80);
  const [maxWidth, setMaxWidth] = useState(1920);
  const [maxHeight, setMaxHeight] = useState(1080);
  const [format, setFormat] = useState<'jpeg' | 'png' | 'webp'>('jpeg');
  const [originalSize, setOriginalSize] = useState<number>(0);
  const [compressedSize, setCompressedSize] = useState<number>(0);
  const [originalDimensions, setOriginalDimensions] = useState<{ width: number; height: number } | null>(null);
  const [compressedBlob, setCompressedBlob] = useState<Blob | null>(null);
  const [compressedDataUrl, setCompressedDataUrl] = useState<string>('');
  const [previewUrl, setPreviewUrl] = useState<string>('');

  React.useEffect(() => {
    if (file && open) {
      loadFile();
    }
  }, [file, open]);

  const loadFile = async () => {
    if (!file) return;

    try {
      setOriginalSize(file.size);
      
      // Get original dimensions
      const dimensions = await getImageDimensions(file);
      setOriginalDimensions(dimensions);

      // Create preview URL
      const url = URL.createObjectURL(file);
      setPreviewUrl(url);

      // Auto-compress with default settings
      await handleCompress();
    } catch (err) {
      console.error('Error loading file:', err);
      setError('Failed to load image');
    }
  };

  const handleCompress = async () => {
    if (!file) return;

    setCompressing(true);
    setError(null);

    try {
      const options: ImageCompressionOptions = {
        maxWidth,
        maxHeight,
        quality: quality / 100,
        format
      };

      const { blob, dataUrl, error: compressionError } = await compressImage(file, options);

      if (compressionError) {
        throw new Error(compressionError);
      }

      setCompressedBlob(blob);
      setCompressedDataUrl(dataUrl);
      setCompressedSize(blob.size);
    } catch (err) {
      console.error('Error compressing image:', err);
      setError(err instanceof Error ? err.message : 'Failed to compress image');
    } finally {
      setCompressing(false);
    }
  };

  const handleConfirm = () => {
    if (compressedBlob && compressedDataUrl) {
      onCompress(compressedBlob, compressedDataUrl);
      handleClose();
    }
  };

  const handleClose = () => {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }
    setCompressedBlob(null);
    setCompressedDataUrl('');
    setPreviewUrl('');
    setError(null);
    onClose();
  };

  const compressionRatio = originalSize > 0 && compressedSize > 0
    ? ((1 - compressedSize / originalSize) * 100).toFixed(1)
    : '0';

  const sizePresets = [
    { label: 'Small', width: 800, height: 600 },
    { label: 'Medium', width: 1280, height: 720 },
    { label: 'Large', width: 1920, height: 1080 },
    { label: 'Original', width: originalDimensions?.width || 1920, height: originalDimensions?.height || 1080 }
  ];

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

        {compressing && <LinearProgress sx={{ mb: 2 }} />}

        <Stack spacing={3}>
          {/* Preview */}
          {(previewUrl || compressedDataUrl) && (
            <Box
              sx={{
                position: 'relative',
                width: '100%',
                maxHeight: 400,
                bgcolor: 'black',
                borderRadius: 1,
                overflow: 'hidden',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}
            >
              <img
                src={compressedDataUrl || previewUrl}
                alt="Preview"
                style={{
                  maxWidth: '100%',
                  maxHeight: 400,
                  objectFit: 'contain'
                }}
              />
            </Box>
          )}

          {/* Size comparison */}
          {originalSize > 0 && compressedSize > 0 && (
            <Paper variant="outlined" sx={{ p: 2 }}>
              <Stack spacing={1}>
                <Stack direction="row" justifyContent="space-between" alignItems="center">
                  <Typography variant="body2" color="text.secondary">
                    Original Size
                  </Typography>
                  <Chip label={formatFileSize(originalSize)} size="small" />
                </Stack>
                <Stack direction="row" justifyContent="space-between" alignItems="center">
                  <Typography variant="body2" color="text.secondary">
                    Compressed Size
                  </Typography>
                  <Chip
                    label={formatFileSize(compressedSize)}
                    size="small"
                    color={compressedSize < originalSize ? 'success' : 'default'}
                  />
                </Stack>
                <Stack direction="row" justifyContent="space-between" alignItems="center">
                  <Typography variant="body2" color="text.secondary">
                    Reduction
                  </Typography>
                  <Chip
                    label={`${compressionRatio}%`}
                    size="small"
                    color={parseFloat(compressionRatio) > 0 ? 'success' : 'default'}
                  />
                </Stack>
                {originalDimensions && (
                  <Stack direction="row" justifyContent="space-between" alignItems="center">
                    <Typography variant="body2" color="text.secondary">
                      Dimensions
                    </Typography>
                    <Chip
                      label={`${originalDimensions.width} × ${originalDimensions.height}`}
                      size="small"
                      icon={<ImageIcon />}
                    />
                  </Stack>
                )}
              </Stack>
            </Paper>
          )}

          {/* Size presets */}
          <FormControl component="fieldset">
            <FormLabel component="legend">Size Preset</FormLabel>
            <Stack direction="row" spacing={1} flexWrap="wrap" sx={{ mt: 1 }}>
              {sizePresets.map((preset) => (
                <Button
                  key={preset.label}
                  size="small"
                  variant={maxWidth === preset.width && maxHeight === preset.height ? 'contained' : 'outlined'}
                  onClick={() => {
                    setMaxWidth(preset.width);
                    setMaxHeight(preset.height);
                  }}
                >
                  {preset.label}
                </Button>
              ))}
            </Stack>
          </FormControl>

          {/* Quality slider */}
          <FormControl component="fieldset">
            <FormLabel component="legend">Quality: {quality}%</FormLabel>
            <Slider
              value={quality}
              onChange={(_, value) => setQuality(value as number)}
              min={10}
              max={100}
              step={5}
              marks={[
                { value: 10, label: '10%' },
                { value: 50, label: '50%' },
                { value: 100, label: '100%' }
              ]}
              valueLabelDisplay="auto"
              sx={{ mt: 2 }}
            />
          </FormControl>

          {/* Format selection */}
          <FormControl component="fieldset">
            <FormLabel component="legend">Format</FormLabel>
            <RadioGroup
              row
              value={format}
              onChange={(e) => setFormat(e.target.value as 'jpeg' | 'png' | 'webp')}
            >
              <FormControlLabel value="jpeg" control={<Radio />} label="JPEG" />
              <FormControlLabel value="png" control={<Radio />} label="PNG" />
              <FormControlLabel value="webp" control={<Radio />} label="WebP" />
            </RadioGroup>
          </FormControl>

          {/* Apply button */}
          <Button
            variant="outlined"
            startIcon={<CompressOutlined />}
            onClick={handleCompress}
            disabled={compressing || !file}
            fullWidth
          >
            {compressing ? 'Compressing...' : 'Apply Compression'}
          </Button>
        </Stack>
      </DialogContent>

      <DialogActions>
        <Button onClick={handleClose}>Cancel</Button>
        <Button
          onClick={handleConfirm}
          variant="contained"
          startIcon={<Check />}
          disabled={!compressedBlob || compressing}
        >
          Use Compressed Image
        </Button>
      </DialogActions>
    </Dialog>
  );
}
