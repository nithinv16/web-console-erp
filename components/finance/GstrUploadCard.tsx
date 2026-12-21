'use client';

/**
 * Upload the GSTR-2A / GSTR-2B JSON downloaded from gst.gov.in
 * (POST /api/gst-reconciliation/gstr-upload). Lists earlier uploads.
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  FormControl,
  InputLabel,
  MenuItem,
  Select,
  Stack,
  Typography,
} from '@mui/material';
import { CloudUpload } from '@mui/icons-material';

const MAX_BYTES = 10 * 1024 * 1024;

export interface GstrUpload {
  id: string;
  gstr_type: 'GSTR2A' | 'GSTR2B';
  tax_period: string;
  source: string;
  fetched_at: string;
}

export interface GstrUploadCardProps {
  /** Called after a successful upload with the period it covered (YYYY-MM-01). */
  onUploaded?: (result: { gstr_type: string; tax_period: string }) => void;
}

function periodLabel(taxPeriod: string): string {
  const [y, m] = taxPeriod.split('-');
  const month = new Date(Date.UTC(Number(y), Number(m) - 1, 1)).toLocaleString('en-IN', {
    month: 'short',
    timeZone: 'UTC',
  });
  return `${month} ${y}`;
}

export default function GstrUploadCard({ onUploaded }: GstrUploadCardProps) {
  const [gstrType, setGstrType] = useState<'auto' | 'GSTR2A' | 'GSTR2B'>('auto');
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const [uploads, setUploads] = useState<GstrUpload[]>([]);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const loadUploads = useCallback(async () => {
    try {
      const response = await fetch('/api/gst-reconciliation/gstr-upload', { credentials: 'same-origin' });
      if (!response.ok) return;
      const payload = await response.json();
      setUploads(Array.isArray(payload?.uploads) ? payload.uploads : []);
    } catch {
      // The list is informational; the upload itself reports its own errors.
    }
  }, []);

  useEffect(() => {
    void loadUploads();
  }, [loadUploads]);

  const handleUpload = async () => {
    if (!file || uploading) return;
    if (file.size > MAX_BYTES) {
      setMessage({ kind: 'error', text: 'File is larger than 10 MB.' });
      return;
    }
    setUploading(true);
    setMessage(null);
    try {
      const form = new FormData();
      form.append('file', file);
      if (gstrType !== 'auto') form.append('gstr_type', gstrType);
      const response = await fetch('/api/gst-reconciliation/gstr-upload', {
        method: 'POST',
        body: form,
        credentials: 'same-origin',
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        setMessage({ kind: 'error', text: payload?.error || `Upload failed (${response.status})` });
        return;
      }
      setMessage({ kind: 'success', text: payload?.message || 'Uploaded.' });
      setFile(null);
      if (inputRef.current) inputRef.current.value = '';
      onUploaded?.({ gstr_type: payload.gstr_type, tax_period: payload.tax_period });
      void loadUploads();
    } catch {
      setMessage({ kind: 'error', text: 'Could not reach the server. Check your connection and try again.' });
    } finally {
      setUploading(false);
    }
  };

  return (
    <Card variant="outlined">
      <CardContent>
        <Typography variant="h6" gutterBottom>Upload GSTR-2A / GSTR-2B</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          On gst.gov.in open Returns → GSTR-2B (or GSTR-2A) for the month, choose Download →
          &quot;Generate JSON file to download&quot;, then upload that file here unchanged.
        </Typography>

        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ sm: 'center' }}>
          <FormControl size="small" sx={{ minWidth: 160 }}>
            <InputLabel id="gstr-type-label">Return</InputLabel>
            <Select
              labelId="gstr-type-label"
              label="Return"
              value={gstrType}
              onChange={(e) => setGstrType(e.target.value as typeof gstrType)}
              disabled={uploading}
            >
              <MenuItem value="auto">Detect from file</MenuItem>
              <MenuItem value="GSTR2B">GSTR-2B</MenuItem>
              <MenuItem value="GSTR2A">GSTR-2A</MenuItem>
            </Select>
          </FormControl>

          <Button variant="outlined" component="label" disabled={uploading}>
            {file ? file.name : 'Choose JSON file'}
            <input
              ref={inputRef}
              hidden
              type="file"
              accept=".json,application/json"
              onChange={(e) => {
                setMessage(null);
                setFile(e.target.files?.[0] ?? null);
              }}
            />
          </Button>

          <Button
            variant="contained"
            onClick={handleUpload}
            disabled={!file || uploading}
            startIcon={uploading ? <CircularProgress size={16} color="inherit" /> : <CloudUpload />}
          >
            {uploading ? 'Uploading…' : 'Upload'}
          </Button>
        </Stack>

        {message && (
          <Alert severity={message.kind} sx={{ mt: 2 }}>{message.text}</Alert>
        )}

        {uploads.length > 0 && (
          <Box sx={{ mt: 2 }}>
            <Typography variant="caption" color="text.secondary">Uploaded</Typography>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mt: 0.5 }}>
              {uploads.map((u) => (
                <Chip
                  key={u.id}
                  size="small"
                  label={`${u.gstr_type === 'GSTR2A' ? 'GSTR-2A' : 'GSTR-2B'} · ${periodLabel(u.tax_period)}`}
                  title={`Uploaded ${new Date(u.fetched_at).toLocaleString('en-IN')}`}
                />
              ))}
            </Box>
          </Box>
        )}
      </CardContent>
    </Card>
  );
}
