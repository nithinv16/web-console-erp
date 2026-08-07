/**
 * User Issue Reporter Component
 * 
 * Allows users to report issues with error logs and screenshots
 * Requirements: 12.7
 */

'use client';

import { useState } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  TextField,
  Box,
  Typography,
  Alert,
  CircularProgress,
  IconButton,
  Chip,
} from '@mui/material';
import {
  BugReport as BugReportIcon,
  Close as CloseIcon,
  AttachFile as AttachFileIcon,
  Screenshot as ScreenshotIcon,
} from '@mui/icons-material';

interface IssueReporterProps {
  open: boolean;
  onClose: () => void;
  errorContext?: {
    message?: string;
    stackTrace?: string;
    pageUrl?: string;
  };
}

export default function IssueReporter({ open, onClose, errorContext }: IssueReporterProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [screenshot, setScreenshot] = useState<File | null>(null);
  const [attachments, setAttachments] = useState<File[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const handleScreenshot = async () => {
    try {
      // Use browser's screenshot API if available
      if ('mediaDevices' in navigator && 'getDisplayMedia' in navigator.mediaDevices) {
        const stream = await navigator.mediaDevices.getDisplayMedia({
          video: { mediaSource: 'screen' } as any,
        });

        const video = document.createElement('video');
        video.srcObject = stream;
        video.play();

        // Wait for video to load
        await new Promise(resolve => {
          video.onloadedmetadata = resolve;
        });

        // Capture frame
        const canvas = document.createElement('canvas');
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(video, 0, 0);

        // Stop stream
        stream.getTracks().forEach(track => track.stop());

        // Convert to blob
        canvas.toBlob(blob => {
          if (blob) {
            const file = new File([blob], 'screenshot.png', { type: 'image/png' });
            setScreenshot(file);
          }
        });
      } else {
        setError('Screenshot capture not supported in this browser');
      }
    } catch (err) {
      console.error('Failed to capture screenshot:', err);
      setError('Failed to capture screenshot');
    }
  };

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files || []);
    setAttachments(prev => [...prev, ...files]);
  };

  const handleRemoveAttachment = (index: number) => {
    setAttachments(prev => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async () => {
    if (!title.trim()) {
      setError('Please provide a title');
      return;
    }

    if (!description.trim()) {
      setError('Please provide a description');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      // Create form data
      const formData = new FormData();
      formData.append('title', title);
      formData.append('description', description);
      
      if (errorContext) {
        formData.append('errorContext', JSON.stringify(errorContext));
      }

      if (screenshot) {
        formData.append('screenshot', screenshot);
      }

      attachments.forEach((file, index) => {
        formData.append(`attachment_${index}`, file);
      });

      // Submit issue
      const response = await fetch('/api/support/issues', {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        throw new Error('Failed to submit issue');
      }

      setSuccess(true);
      setTimeout(() => {
        handleClose();
      }, 2000);
    } catch (err) {
      console.error('Failed to submit issue:', err);
      setError('Failed to submit issue. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    setTitle('');
    setDescription('');
    setScreenshot(null);
    setAttachments([]);
    setError(null);
    setSuccess(false);
    onClose();
  };

  return (
    <Dialog open={open} onClose={handleClose} maxWidth="md" fullWidth>
      <DialogTitle>
        <Box display="flex" alignItems="center" justifyContent="space-between">
          <Box display="flex" alignItems="center" gap={1}>
            <BugReportIcon />
            <Typography variant="h6">Report an Issue</Typography>
          </Box>
          <IconButton onClick={handleClose} size="small">
            <CloseIcon />
          </IconButton>
        </Box>
      </DialogTitle>

      <DialogContent>
        {error && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {error}
          </Alert>
        )}

        {success && (
          <Alert severity="success" sx={{ mb: 2 }}>
            Issue reported successfully! Thank you for your feedback.
          </Alert>
        )}

        <Box display="flex" flexDirection="column" gap={2}>
          <TextField
            label="Title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            fullWidth
            required
            placeholder="Brief description of the issue"
          />

          <TextField
            label="Description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            fullWidth
            required
            multiline
            rows={4}
            placeholder="Please provide detailed information about the issue..."
          />

          {errorContext && (
            <Alert severity="info">
              <Typography variant="body2" fontWeight="bold">
                Error Context Attached
              </Typography>
              <Typography variant="caption">
                Page: {errorContext.pageUrl || 'Unknown'}
              </Typography>
              {errorContext.message && (
                <Typography variant="caption" display="block">
                  Error: {errorContext.message}
                </Typography>
              )}
            </Alert>
          )}

          <Box>
            <Typography variant="subtitle2" gutterBottom>
              Attachments
            </Typography>
            
            <Box display="flex" gap={1} mb={2}>
              <Button
                variant="outlined"
                startIcon={<ScreenshotIcon />}
                onClick={handleScreenshot}
                size="small"
              >
                Capture Screenshot
              </Button>

              <Button
                variant="outlined"
                component="label"
                startIcon={<AttachFileIcon />}
                size="small"
              >
                Attach Files
                <input
                  type="file"
                  hidden
                  multiple
                  onChange={handleFileUpload}
                  accept="image/*,.pdf,.txt,.log"
                />
              </Button>
            </Box>

            {screenshot && (
              <Box mb={1}>
                <Chip
                  label="Screenshot attached"
                  onDelete={() => setScreenshot(null)}
                  color="primary"
                  size="small"
                />
              </Box>
            )}

            {attachments.length > 0 && (
              <Box display="flex" flexWrap="wrap" gap={1}>
                {attachments.map((file, index) => (
                  <Chip
                    key={index}
                    label={file.name}
                    onDelete={() => handleRemoveAttachment(index)}
                    size="small"
                  />
                ))}
              </Box>
            )}
          </Box>
        </Box>
      </DialogContent>

      <DialogActions>
        <Button onClick={handleClose} disabled={loading}>
          Cancel
        </Button>
        <Button
          onClick={handleSubmit}
          variant="contained"
          disabled={loading || success}
          startIcon={loading ? <CircularProgress size={20} /> : <BugReportIcon />}
        >
          {loading ? 'Submitting...' : 'Submit Issue'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
