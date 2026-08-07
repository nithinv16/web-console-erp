'use client';

import React, { useState, useEffect } from 'react';
import {
  Box,
  Button,
  Paper,
  Typography,
  Stack,
  IconButton,
  Chip,
  Alert,
  CircularProgress,
  Link,
  Tooltip
} from '@mui/material';
import {
  MyLocation,
  LocationOn,
  Refresh,
  OpenInNew,
  GpsFixed,
  GpsNotFixed
} from '@mui/icons-material';
import {
  getCurrentLocation,
  watchLocation,
  clearLocationWatch,
  formatLocation,
  getGoogleMapsUrl,
  type GPSLocation
} from '@/lib/services/camera';

interface LocationTrackerProps {
  onLocationChange?: (location: GPSLocation | null) => void;
  autoStart?: boolean;
  showMap?: boolean;
  continuous?: boolean;
}

export default function LocationTracker({
  onLocationChange,
  autoStart = false,
  showMap = true,
  continuous = false
}: LocationTrackerProps) {
  const [location, setLocation] = useState<GPSLocation | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [watching, setWatching] = useState(false);
  const [watchId, setWatchId] = useState<number | null>(null);

  useEffect(() => {
    if (autoStart) {
      if (continuous) {
        startWatching();
      } else {
        fetchLocation();
      }
    }

    return () => {
      if (watchId !== null) {
        clearLocationWatch(watchId);
      }
    };
  }, [autoStart, continuous]);

  const fetchLocation = async () => {
    setLoading(true);
    setError(null);

    const { location: gpsLocation, error: locationError } = await getCurrentLocation();

    if (gpsLocation) {
      setLocation(gpsLocation);
      onLocationChange?.(gpsLocation);
    } else if (locationError) {
      setError(locationError);
      onLocationChange?.(null);
    }

    setLoading(false);
  };

  const startWatching = () => {
    setError(null);
    setWatching(true);

    const id = watchLocation(
      (gpsLocation) => {
        setLocation(gpsLocation);
        onLocationChange?.(gpsLocation);
      },
      (err) => {
        setError(err);
        setWatching(false);
        onLocationChange?.(null);
      }
    );

    if (id !== null) {
      setWatchId(id);
    } else {
      setWatching(false);
      setError('Failed to start location tracking');
    }
  };

  const stopWatching = () => {
    if (watchId !== null) {
      clearLocationWatch(watchId);
      setWatchId(null);
    }
    setWatching(false);
  };

  const handleToggleTracking = () => {
    if (watching) {
      stopWatching();
    } else {
      startWatching();
    }
  };

  const getAccuracyColor = (accuracy: number): 'success' | 'warning' | 'error' => {
    if (accuracy <= 10) return 'success';
    if (accuracy <= 50) return 'warning';
    return 'error';
  };

  const getAccuracyLabel = (accuracy: number): string => {
    if (accuracy <= 10) return 'Excellent';
    if (accuracy <= 50) return 'Good';
    if (accuracy <= 100) return 'Fair';
    return 'Poor';
  };

  return (
    <Paper variant="outlined" sx={{ p: 2 }}>
      <Stack spacing={2}>
        {/* Header */}
        <Stack direction="row" alignItems="center" justifyContent="space-between">
          <Stack direction="row" alignItems="center" spacing={1}>
            <LocationOn color={location ? 'success' : 'action'} />
            <Typography variant="subtitle2" fontWeight="medium">
              GPS Location
            </Typography>
          </Stack>
          
          <Stack direction="row" spacing={1}>
            {continuous && (
              <Tooltip title={watching ? 'Stop tracking' : 'Start tracking'}>
                <IconButton
                  size="small"
                  onClick={handleToggleTracking}
                  color={watching ? 'primary' : 'default'}
                >
                  {watching ? <GpsFixed /> : <GpsNotFixed />}
                </IconButton>
              </Tooltip>
            )}
            
            {!continuous && (
              <Tooltip title="Refresh location">
                <IconButton
                  size="small"
                  onClick={fetchLocation}
                  disabled={loading}
                >
                  {loading ? <CircularProgress size={20} /> : <Refresh />}
                </IconButton>
              </Tooltip>
            )}
          </Stack>
        </Stack>

        {/* Error */}
        {error && (
          <Alert severity="error" onClose={() => setError(null)}>
            {error}
          </Alert>
        )}

        {/* Loading */}
        {loading && !location && (
          <Box display="flex" alignItems="center" gap={1}>
            <CircularProgress size={16} />
            <Typography variant="body2" color="text.secondary">
              Getting location...
            </Typography>
          </Box>
        )}

        {/* Location info */}
        {location && (
          <Stack spacing={1.5}>
            {/* Coordinates */}
            <Box>
              <Typography variant="caption" color="text.secondary" display="block">
                Coordinates
              </Typography>
              <Typography variant="body2" fontFamily="monospace">
                {formatLocation(location)}
              </Typography>
            </Box>

            {/* Accuracy */}
            <Stack direction="row" spacing={1} alignItems="center">
              <Typography variant="caption" color="text.secondary">
                Accuracy:
              </Typography>
              <Chip
                label={`±${Math.round(location.accuracy)}m`}
                size="small"
                color={getAccuracyColor(location.accuracy)}
                variant="outlined"
              />
              <Typography variant="caption" color="text.secondary">
                ({getAccuracyLabel(location.accuracy)})
              </Typography>
            </Stack>

            {/* Additional info */}
            <Stack direction="row" spacing={1} flexWrap="wrap">
              {location.altitude !== null && location.altitude !== undefined && (
                <Chip
                  label={`Alt: ${Math.round(location.altitude)}m`}
                  size="small"
                  variant="outlined"
                />
              )}
              {location.speed !== null && location.speed !== undefined && location.speed > 0 && (
                <Chip
                  label={`Speed: ${(location.speed * 3.6).toFixed(1)} km/h`}
                  size="small"
                  variant="outlined"
                />
              )}
              {location.heading !== null && location.heading !== undefined && (
                <Chip
                  label={`Heading: ${Math.round(location.heading)}°`}
                  size="small"
                  variant="outlined"
                />
              )}
            </Stack>

            {/* Timestamp */}
            <Typography variant="caption" color="text.secondary">
              Last updated: {new Date(location.timestamp).toLocaleString()}
            </Typography>

            {/* Map link */}
            {showMap && (
              <Link
                href={getGoogleMapsUrl(location)}
                target="_blank"
                rel="noopener noreferrer"
                sx={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 0.5,
                  textDecoration: 'none'
                }}
              >
                <Typography variant="body2">
                  View on Google Maps
                </Typography>
                <OpenInNew fontSize="small" />
              </Link>
            )}
          </Stack>
        )}

        {/* Get location button */}
        {!location && !loading && !watching && (
          <Button
            variant="outlined"
            startIcon={<MyLocation />}
            onClick={continuous ? startWatching : fetchLocation}
            fullWidth
          >
            {continuous ? 'Start Tracking' : 'Get Current Location'}
          </Button>
        )}

        {/* Status indicator */}
        {watching && (
          <Alert severity="info" icon={<GpsFixed />}>
            Continuously tracking location...
          </Alert>
        )}
      </Stack>
    </Paper>
  );
}
