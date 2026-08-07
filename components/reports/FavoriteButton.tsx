/**
 * Favorite Button Component
 * 
 * Button to add/remove reports from favorites
 * Requirements: 16.10
 */

'use client'

import React, { useState } from 'react'
import { IconButton, Tooltip, CircularProgress } from '@mui/material'
import { Star, StarBorder } from '@mui/icons-material'
import { useReportFavorites } from '@/hooks/useReportFavorites'

interface FavoriteButtonProps {
  reportId: string
  reportName: string
  savedConfiguration?: any
  size?: 'small' | 'medium' | 'large'
  showTooltip?: boolean
}

export default function FavoriteButton({
  reportId,
  reportName,
  savedConfiguration,
  size = 'medium',
  showTooltip = true,
}: FavoriteButtonProps) {
  const { isFavorite, addFavorite, removeFavorite } = useReportFavorites()
  const [loading, setLoading] = useState(false)

  const favorite = isFavorite(reportId)

  const handleToggleFavorite = async (e: React.MouseEvent) => {
    e.stopPropagation() // Prevent event bubbling
    
    try {
      setLoading(true)

      if (favorite) {
        await removeFavorite(reportId)
      } else {
        await addFavorite(reportId, reportName, savedConfiguration)
      }
    } catch (error) {
      console.error('Error toggling favorite:', error)
      alert(error instanceof Error ? error.message : 'Failed to update favorite')
    } finally {
      setLoading(false)
    }
  }

  const button = (
    <IconButton
      onClick={handleToggleFavorite}
      disabled={loading}
      size={size}
      sx={{
        color: favorite ? 'warning.main' : 'action.active',
        '&:hover': {
          color: 'warning.main',
        },
      }}
    >
      {loading ? (
        <CircularProgress size={size === 'small' ? 16 : 24} />
      ) : favorite ? (
        <Star />
      ) : (
        <StarBorder />
      )}
    </IconButton>
  )

  if (!showTooltip) {
    return button
  }

  return (
    <Tooltip title={favorite ? 'Remove from favorites' : 'Add to favorites'}>
      {button}
    </Tooltip>
  )
}
