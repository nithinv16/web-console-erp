'use client';

import React, { useState, useEffect } from 'react';
import {
  Box,
  Card,
  CardContent,
  Typography,
  Grid,
  Button,
  Alert,
  AlertTitle,
  Chip,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  CircularProgress,
  Divider,
  List,
  ListItem,
  ListItemText,
  ListItemIcon,
  IconButton,
  Tooltip
} from '@mui/material';
import {
  Security as SecurityIcon,
  VpnKey as KeyIcon,
  Refresh as RefreshIcon,
  CheckCircle as CheckIcon,
  Warning as WarningIcon,
  Error as ErrorIcon,
  Info as InfoIcon,
  ContentCopy as CopyIcon,
  Visibility as VisibilityIcon,
  VisibilityOff as VisibilityOffIcon
} from '@mui/icons-material';
// lib/utils/key-management is server-only; everything it provides comes from
// /api/admin/encryption/status (administrators only).
import { EncryptionService } from '@/lib/services/encryption';

interface KeyStats {
  totalKeys: number;
  activeKeys: number;
  rotatedKeys: number;
  revokedKeys: number;
  keysNeedingRotation: number;
}

export default function EncryptionSettingsPage() {
  const [loading, setLoading] = useState(true);
  const [keyStats, setKeyStats] = useState<KeyStats | null>(null);
  const [envValidation, setEnvValidation] = useState<any>(null);
  const [showSetupDialog, setShowSetupDialog] = useState(false);
  const [showTestDialog, setShowTestDialog] = useState(false);
  const [testData, setTestData] = useState('');
  const [encryptedData, setEncryptedData] = useState('');
  const [decryptedData, setDecryptedData] = useState('');
  const [showEncrypted, setShowEncrypted] = useState(false);
  const [setupInstructions, setSetupInstructions] = useState('');
  const [loadError, setLoadError] = useState('');
  const [actionMessage, setActionMessage] = useState<{ severity: 'success' | 'error' | 'info'; text: string } | null>(null);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    setLoadError('');
    try {
      const res = await fetch('/api/admin/encryption/status', { cache: 'no-store' });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setLoadError(
          res.status === 403
            ? 'Administrator privileges are required to view encryption settings.'
            : body?.error || 'Failed to load encryption status.'
        );
        setKeyStats(null);
        setEnvValidation(null);
        return;
      }
      setKeyStats(body.rotation ?? null);
      setEnvValidation(body.environment ?? null);
      setSetupInstructions(typeof body.setupInstructions === 'string' ? body.setupInstructions : '');
    } catch (error) {
      console.error('Failed to load encryption data:', error);
      setLoadError('Failed to load encryption status.');
    } finally {
      setLoading(false);
    }
  };

  const handleTestEncryption = () => {
    if (!testData) return;

    try {
      const encryptionService = EncryptionService.getInstance();
      const encrypted = encryptionService.encrypt(testData);
      setEncryptedData(JSON.stringify(encrypted, null, 2));
      
      const decrypted = encryptionService.decrypt(encrypted);
      setDecryptedData(decrypted);
    } catch (error: any) {
      setEncryptedData('Error: ' + error.message);
      setDecryptedData('Error: ' + error.message);
    }
  };

  const handleCopySetupInstructions = () => {
    if (setupInstructions) navigator.clipboard.writeText(setupInstructions);
  };

  const postAction = async (action: 'rotate' | 'cleanup') => {
    const res = await fetch('/api/admin/encryption/status', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action }),
    });
    const body = await res.json().catch(() => ({}));
    return { ok: res.ok, body };
  };

  const handleRotateKeys = async () => {
    setActionMessage(null);
    try {
      const { ok, body } = await postAction('rotate');
      if (!ok) {
        setActionMessage({ severity: 'info', text: body?.error || 'Key rotation failed.' });
        return;
      }
      setActionMessage({ severity: 'success', text: 'Key rotation completed.' });
      await loadData();
    } catch (error) {
      console.error('Key rotation failed:', error);
      setActionMessage({ severity: 'error', text: 'Key rotation failed.' });
    }
  };

  const handleCleanupExpiredKeys = async () => {
    setActionMessage(null);
    try {
      const { ok, body } = await postAction('cleanup');
      if (!ok) {
        setActionMessage({ severity: 'error', text: body?.error || 'Cleanup failed.' });
        return;
      }
      setActionMessage({ severity: 'success', text: `Cleaned up ${Number(body?.cleaned) || 0} expired keys.` });
      await loadData();
    } catch (error) {
      console.error('Cleanup failed:', error);
      setActionMessage({ severity: 'error', text: 'Cleanup failed.' });
    }
  };

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="400px">
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box sx={{ p: 3 }}>
      <Box sx={{ mb: 3, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Typography variant="h4">
          <SecurityIcon sx={{ mr: 1, verticalAlign: 'middle' }} />
          Encryption Management
        </Typography>
        <Box>
          <Button
            variant="outlined"
            startIcon={<InfoIcon />}
            onClick={() => setShowSetupDialog(true)}
            sx={{ mr: 1 }}
          >
            Setup Instructions
          </Button>
          <Button
            variant="outlined"
            startIcon={<SecurityIcon />}
            onClick={() => setShowTestDialog(true)}
          >
            Test Encryption
          </Button>
        </Box>
      </Box>

      {loadError && (
        <Alert severity="error" sx={{ mb: 3 }}>
          {loadError}
        </Alert>
      )}

      {actionMessage && (
        <Alert severity={actionMessage.severity} sx={{ mb: 3 }} onClose={() => setActionMessage(null)}>
          {actionMessage.text}
        </Alert>
      )}

      {/* Environment Validation */}
      {envValidation && (
        <Card sx={{ mb: 3 }}>
          <CardContent>
            <Typography variant="h6" gutterBottom>
              Environment Configuration
            </Typography>
            
            {!envValidation.isValid && (
              <Alert severity="error" sx={{ mb: 2 }}>
                <AlertTitle>Configuration Issues</AlertTitle>
                <List dense>
                  {envValidation.issues.map((issue: string, index: number) => (
                    <ListItem key={index}>
                      <ListItemIcon>
                        <ErrorIcon color="error" />
                      </ListItemIcon>
                      <ListItemText primary={issue} />
                    </ListItem>
                  ))}
                </List>
              </Alert>
            )}

            {envValidation.warnings.length > 0 && (
              <Alert severity="warning" sx={{ mb: 2 }}>
                <AlertTitle>Warnings</AlertTitle>
                <List dense>
                  {envValidation.warnings.map((warning: string, index: number) => (
                    <ListItem key={index}>
                      <ListItemIcon>
                        <WarningIcon color="warning" />
                      </ListItemIcon>
                      <ListItemText primary={warning} />
                    </ListItem>
                  ))}
                </List>
              </Alert>
            )}

            {envValidation.isValid && envValidation.warnings.length === 0 && (
              <Alert severity="success">
                <AlertTitle>Configuration Valid</AlertTitle>
                Encryption is properly configured and ready to use.
              </Alert>
            )}
          </CardContent>
        </Card>
      )}

      {/* Key Statistics */}
      {keyStats && (
        <Card sx={{ mb: 3 }}>
          <CardContent>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
              <Typography variant="h6">
                <KeyIcon sx={{ mr: 1, verticalAlign: 'middle' }} />
                Encryption Keys
              </Typography>
              <Box>
                <Button
                  variant="outlined"
                  size="small"
                  startIcon={<RefreshIcon />}
                  onClick={handleRotateKeys}
                  sx={{ mr: 1 }}
                  disabled={keyStats.keysNeedingRotation === 0}
                >
                  Rotate Keys ({keyStats.keysNeedingRotation})
                </Button>
                <Button
                  variant="outlined"
                  size="small"
                  onClick={handleCleanupExpiredKeys}
                >
                  Cleanup Expired
                </Button>
              </Box>
            </Box>

            <Grid container spacing={2}>
              <Grid item xs={12} sm={6} md={2.4}>
                <Paper sx={{ p: 2, textAlign: 'center' }}>
                  <Typography variant="h4" color="primary">
                    {keyStats.totalKeys}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Total Keys
                  </Typography>
                </Paper>
              </Grid>
              <Grid item xs={12} sm={6} md={2.4}>
                <Paper sx={{ p: 2, textAlign: 'center' }}>
                  <Typography variant="h4" color="success.main">
                    {keyStats.activeKeys}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Active Keys
                  </Typography>
                </Paper>
              </Grid>
              <Grid item xs={12} sm={6} md={2.4}>
                <Paper sx={{ p: 2, textAlign: 'center' }}>
                  <Typography variant="h4" color="info.main">
                    {keyStats.rotatedKeys}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Rotated Keys
                  </Typography>
                </Paper>
              </Grid>
              <Grid item xs={12} sm={6} md={2.4}>
                <Paper sx={{ p: 2, textAlign: 'center' }}>
                  <Typography variant="h4" color="error.main">
                    {keyStats.revokedKeys}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Revoked Keys
                  </Typography>
                </Paper>
              </Grid>
              <Grid item xs={12} sm={6} md={2.4}>
                <Paper sx={{ p: 2, textAlign: 'center' }}>
                  <Typography variant="h4" color="warning.main">
                    {keyStats.keysNeedingRotation}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Need Rotation
                  </Typography>
                </Paper>
              </Grid>
            </Grid>
          </CardContent>
        </Card>
      )}

      {/* Security Features */}
      <Card>
        <CardContent>
          <Typography variant="h6" gutterBottom>
            Security Features
          </Typography>
          <Grid container spacing={2}>
            <Grid item xs={12} md={6}>
              <List>
                <ListItem>
                  <ListItemIcon>
                    <CheckIcon color="success" />
                  </ListItemIcon>
                  <ListItemText
                    primary="Encryption at Rest"
                    secondary="AES-256-GCM encryption for sensitive data"
                  />
                </ListItem>
                <ListItem>
                  <ListItemIcon>
                    <CheckIcon color="success" />
                  </ListItemIcon>
                  <ListItemText
                    primary="Encryption in Transit"
                    secondary="HTTPS/TLS 1.2+ for all communications"
                  />
                </ListItem>
                <ListItem>
                  <ListItemIcon>
                    <CheckIcon color="success" />
                  </ListItemIcon>
                  <ListItemText
                    primary="Key Derivation"
                    secondary="PBKDF2 with 100,000 iterations"
                  />
                </ListItem>
              </List>
            </Grid>
            <Grid item xs={12} md={6}>
              <List>
                <ListItem>
                  <ListItemIcon>
                    <CheckIcon color="success" />
                  </ListItemIcon>
                  <ListItemText
                    primary="Data Masking"
                    secondary="Automatic masking in logs and displays"
                  />
                </ListItem>
                <ListItem>
                  <ListItemIcon>
                    <CheckIcon color="success" />
                  </ListItemIcon>
                  <ListItemText
                    primary="Key Rotation"
                    secondary="Automatic key rotation every 90 days"
                  />
                </ListItem>
                <ListItem>
                  <ListItemIcon>
                    <CheckIcon color="success" />
                  </ListItemIcon>
                  <ListItemText
                    primary="Audit Logging"
                    secondary="Complete audit trail for all operations"
                  />
                </ListItem>
              </List>
            </Grid>
          </Grid>
        </CardContent>
      </Card>

      {/* Setup Instructions Dialog */}
      <Dialog
        open={showSetupDialog}
        onClose={() => setShowSetupDialog(false)}
        maxWidth="md"
        fullWidth
      >
        <DialogTitle>
          Encryption Setup Instructions
        </DialogTitle>
        <DialogContent>
          <Alert severity="info" sx={{ mb: 2 }}>
            Follow these instructions to set up encryption for your ERP system.
          </Alert>
          <TextField
            multiline
            rows={15}
            fullWidth
            value={setupInstructions || 'Setup instructions are unavailable (administrator access required).'}
            InputProps={{
              readOnly: true,
              sx: { fontFamily: 'monospace', fontSize: '0.875rem' }
            }}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={handleCopySetupInstructions} startIcon={<CopyIcon />}>
            Copy to Clipboard
          </Button>
          <Button onClick={() => setShowSetupDialog(false)}>
            Close
          </Button>
        </DialogActions>
      </Dialog>

      {/* Test Encryption Dialog */}
      <Dialog
        open={showTestDialog}
        onClose={() => setShowTestDialog(false)}
        maxWidth="md"
        fullWidth
      >
        <DialogTitle>
          Test Encryption
        </DialogTitle>
        <DialogContent>
          <Box sx={{ mt: 2 }}>
            <TextField
              label="Data to Encrypt"
              fullWidth
              multiline
              rows={3}
              value={testData}
              onChange={(e) => setTestData(e.target.value)}
              placeholder="Enter sensitive data to test encryption..."
              sx={{ mb: 2 }}
            />
            
            <Button
              variant="contained"
              onClick={handleTestEncryption}
              disabled={!testData}
              fullWidth
              sx={{ mb: 2 }}
            >
              Encrypt & Decrypt
            </Button>

            {encryptedData && (
              <>
                <Divider sx={{ my: 2 }} />
                <Box sx={{ mb: 2 }}>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
                    <Typography variant="subtitle2">Encrypted Data:</Typography>
                    <IconButton
                      size="small"
                      onClick={() => setShowEncrypted(!showEncrypted)}
                    >
                      {showEncrypted ? <VisibilityOffIcon /> : <VisibilityIcon />}
                    </IconButton>
                  </Box>
                  <TextField
                    fullWidth
                    multiline
                    rows={4}
                    value={showEncrypted ? encryptedData : '••••••••••••••••••••'}
                    InputProps={{
                      readOnly: true,
                      sx: { fontFamily: 'monospace', fontSize: '0.75rem' }
                    }}
                  />
                </Box>

                <Box>
                  <Typography variant="subtitle2" gutterBottom>
                    Decrypted Data:
                  </Typography>
                  <TextField
                    fullWidth
                    multiline
                    rows={3}
                    value={decryptedData}
                    InputProps={{
                      readOnly: true
                    }}
                  />
                  {decryptedData === testData && (
                    <Alert severity="success" sx={{ mt: 1 }}>
                      <CheckIcon sx={{ mr: 1 }} />
                      Encryption and decryption successful!
                    </Alert>
                  )}
                </Box>
              </>
            )}
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => {
            setShowTestDialog(false);
            setTestData('');
            setEncryptedData('');
            setDecryptedData('');
          }}>
            Close
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
