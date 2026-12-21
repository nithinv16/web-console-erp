'use client';

import { Box, Container, Typography, Button, Paper } from '@mui/material';
import WifiOffIcon from '@mui/icons-material/WifiOff';
import RefreshIcon from '@mui/icons-material/Refresh';
import { useRouter } from 'next/navigation';

export default function OfflinePage() {
  const router = useRouter();

  const handleRetry = () => {
    if (navigator.onLine) {
      router.refresh();
    } else {
      alert('You are still offline. Please check your internet connection.');
    }
  };

  return (
    <Container maxWidth="sm">
      <Box
        sx={{
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Paper
          elevation={3}
          sx={{
            p: 4,
            textAlign: 'center',
            borderRadius: 2,
          }}
        >
          <WifiOffIcon
            sx={{
              fontSize: 80,
              color: 'text.secondary',
              mb: 2,
            }}
          />
          
          <Typography variant="h4" gutterBottom>
            You&apos;re Offline
          </Typography>
          
          <Typography variant="body1" color="text.secondary" paragraph>
            It looks like you&apos;ve lost your internet connection. Some features may not be available until you&apos;re back online.
          </Typography>
          
          <Typography variant="body2" color="text.secondary" paragraph>
            Don&apos;t worry! You can still view cached data and any changes you make will be synced when you reconnect.
          </Typography>
          
          <Button
            variant="contained"
            startIcon={<RefreshIcon />}
            onClick={handleRetry}
            sx={{ mt: 2 }}
          >
            Try Again
          </Button>
          
          <Box sx={{ mt: 3 }}>
            <Typography variant="caption" color="text.secondary">
              Tip: Check your WiFi or mobile data connection
            </Typography>
          </Box>
        </Paper>
      </Box>
    </Container>
  );
}
