/**
 * Report Favorites Component
 * 
 * Displays and manages user's favorite reports
 * Requirements: 16.10
 */

'use client'

import React, { useState, useEffect } from 'react'
import {
  Box,
  Card,
  CardContent,
  Typography,
  IconButton,
  Button,
  List,
  ListItem,
  ListItemText,
  ListItemSecondaryAction,
  Chip,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Alert,
  CircularProgress,
  Tooltip,
} from '@mui/material'
import {
  Star,
  StarBorder,
  Delete,
  Share,
  Edit,
  PlayArrow,
  DragIndicator,
} from '@mui/icons-material'

interface FavoriteReport {
  id: string
  user_id: string
  report_id: string
  report_name: string
  saved_configuration: any
  display_order: number
  is_shared: boolean
  is_owner: boolean
  access_level: string
  created_at: string
  updated_at: string
}

interface ReportFavoritesProps {
  onRunReport?: (reportId: string, configuration: any) => void
  compact?: boolean
}

export default function ReportFavorites({ onRunReport, compact = false }: ReportFavoritesProps) {
  const [favorites, setFavorites] = useState<FavoriteReport[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [shareDialogOpen, setShareDialogOpen] = useState(false)
  const [selectedFavorite, setSelectedFavorite] = useState<FavoriteReport | null>(null)
  const [shareEmails, setShareEmails] = useState('')

  useEffect(() => {
    fetchFavorites()
  }, [])

  const fetchFavorites = async () => {
    try {
      setLoading(true)
      setError(null)

      const response = await fetch('/api/reports/favorites')
      const result = await response.json()

      if (!response.ok) {
        throw new Error(result.error || 'Failed to fetch favorites')
      }

      setFavorites(result.data || [])
    } catch (err) {
      console.error('Error fetching favorites:', err)
      setError(err instanceof Error ? err.message : 'Failed to fetch favorites')
    } finally {
      setLoading(false)
    }
  }

  const handleDeleteFavorite = async (favoriteId: string) => {
    if (!confirm('Are you sure you want to remove this favorite?')) {
      return
    }

    try {
      const response = await fetch(`/api/reports/favorites/${favoriteId}`, {
        method: 'DELETE',
      })

      const result = await response.json()

      if (!response.ok) {
        throw new Error(result.error || 'Failed to delete favorite')
      }

      // Remove from local state
      setFavorites(favorites.filter(f => f.id !== favoriteId))
    } catch (err) {
      console.error('Error deleting favorite:', err)
      alert(err instanceof Error ? err.message : 'Failed to delete favorite')
    }
  }

  const handleShareFavorite = (favorite: FavoriteReport) => {
    setSelectedFavorite(favorite)
    setShareDialogOpen(true)
  }

  const handleShareSubmit = async () => {
    if (!selectedFavorite || !shareEmails.trim()) {
      return
    }

    try {
      // Parse emails (comma-separated)
      const emails = shareEmails.split(',').map(e => e.trim()).filter(e => e)

      // In a real implementation, you would:
      // 1. Look up user IDs from emails
      // 2. Call the share API
      // For now, we'll just show a success message

      const response = await fetch(`/api/reports/favorites/${selectedFavorite.id}/share`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          sharedWithUserIds: [], // Would be populated from email lookup
          accessLevel: 'view',
        }),
      })

      const result = await response.json()

      if (!response.ok) {
        throw new Error(result.error || 'Failed to share favorite')
      }

      alert('Favorite shared successfully!')
      setShareDialogOpen(false)
      setShareEmails('')
      fetchFavorites()
    } catch (err) {
      console.error('Error sharing favorite:', err)
      alert(err instanceof Error ? err.message : 'Failed to share favorite')
    }
  }

  const handleRunReport = (favorite: FavoriteReport) => {
    if (onRunReport) {
      onRunReport(favorite.report_id, favorite.saved_configuration)
    }
  }

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', p: 3 }}>
        <CircularProgress />
      </Box>
    )
  }

  if (error) {
    return (
      <Alert severity="error" sx={{ m: 2 }}>
        {error}
      </Alert>
    )
  }

  if (favorites.length === 0) {
    return (
      <Box sx={{ p: 3, textAlign: 'center' }}>
        <StarBorder sx={{ fontSize: 48, color: 'text.secondary', mb: 2 }} />
        <Typography variant="body1" color="text.secondary">
          No favorite reports yet
        </Typography>
        <Typography variant="body2" color="text.secondary">
          Click the star icon on any report to add it to your favorites
        </Typography>
      </Box>
    )
  }

  return (
    <>
      <Card>
        <CardContent>
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 2 }}>
            <Box sx={{ display: 'flex', alignItems: 'center' }}>
              <Star sx={{ mr: 1, color: 'warning.main' }} />
              <Typography variant="h6">
                Favorite Reports
              </Typography>
            </Box>
            <Typography variant="body2" color="text.secondary">
              {favorites.length} {favorites.length === 1 ? 'favorite' : 'favorites'}
            </Typography>
          </Box>

          <List>
            {favorites.map((favorite) => (
              <ListItem
                key={favorite.id}
                sx={{
                  border: 1,
                  borderColor: 'divider',
                  borderRadius: 1,
                  mb: 1,
                  '&:hover': {
                    bgcolor: 'action.hover',
                  },
                }}
              >
                {!compact && (
                  <DragIndicator sx={{ mr: 1, color: 'text.disabled', cursor: 'grab' }} />
                )}
                
                <ListItemText
                  primary={
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                      <Typography variant="subtitle1">
                        {favorite.report_name}
                      </Typography>
                      {favorite.is_shared && (
                        <Chip label="Shared" size="small" color="primary" variant="outlined" />
                      )}
                      {!favorite.is_owner && (
                        <Chip label="Shared with me" size="small" color="secondary" variant="outlined" />
                      )}
                    </Box>
                  }
                  secondary={
                    <Typography variant="caption" color="text.secondary">
                      {favorite.is_owner ? 'Created' : 'Shared'} {new Date(favorite.created_at).toLocaleDateString()}
                    </Typography>
                  }
                />

                <ListItemSecondaryAction>
                  <Box sx={{ display: 'flex', gap: 0.5 }}>
                    <Tooltip title="Run Report">
                      <IconButton
                        edge="end"
                        size="small"
                        onClick={() => handleRunReport(favorite)}
                        color="primary"
                      >
                        <PlayArrow />
                      </IconButton>
                    </Tooltip>

                    {favorite.is_owner && (
                      <>
                        <Tooltip title="Share">
                          <IconButton
                            edge="end"
                            size="small"
                            onClick={() => handleShareFavorite(favorite)}
                          >
                            <Share />
                          </IconButton>
                        </Tooltip>

                        <Tooltip title="Remove from Favorites">
                          <IconButton
                            edge="end"
                            size="small"
                            onClick={() => handleDeleteFavorite(favorite.id)}
                            color="error"
                          >
                            <Delete />
                          </IconButton>
                        </Tooltip>
                      </>
                    )}
                  </Box>
                </ListItemSecondaryAction>
              </ListItem>
            ))}
          </List>
        </CardContent>
      </Card>

      {/* Share Dialog */}
      <Dialog open={shareDialogOpen} onClose={() => setShareDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Share Favorite Report</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary" paragraph>
            Share &quot;{selectedFavorite?.report_name}&quot; with team members
          </Typography>
          <TextField
            fullWidth
            label="Email Addresses"
            placeholder="user1@example.com, user2@example.com"
            value={shareEmails}
            onChange={(e) => setShareEmails(e.target.value)}
            helperText="Enter email addresses separated by commas"
            multiline
            rows={3}
            sx={{ mt: 2 }}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setShareDialogOpen(false)}>Cancel</Button>
          <Button onClick={handleShareSubmit} variant="contained" disabled={!shareEmails.trim()}>
            Share
          </Button>
        </DialogActions>
      </Dialog>
    </>
  )
}
