/**
 * useReportFavorites Hook
 * 
 * React hook for managing report favorites
 * Requirements: 16.10
 */

import { useState, useEffect, useCallback } from 'react'

export interface FavoriteReport {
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

export interface UseReportFavoritesReturn {
  favorites: FavoriteReport[]
  loading: boolean
  error: string | null
  isFavorite: (reportId: string) => boolean
  addFavorite: (reportId: string, reportName: string, configuration?: any) => Promise<void>
  removeFavorite: (reportId: string) => Promise<void>
  updateFavorite: (favoriteId: string, updates: Partial<FavoriteReport>) => Promise<void>
  shareFavorite: (favoriteId: string, userIds: string[], teamIds?: string[]) => Promise<void>
  unshareFavorite: (favoriteId: string) => Promise<void>
  refreshFavorites: () => Promise<void>
}

export function useReportFavorites(): UseReportFavoritesReturn {
  const [favorites, setFavorites] = useState<FavoriteReport[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchFavorites = useCallback(async () => {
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
  }, [])

  useEffect(() => {
    fetchFavorites()
  }, [fetchFavorites])

  const isFavorite = useCallback(
    (reportId: string): boolean => {
      return favorites.some(f => f.report_id === reportId)
    },
    [favorites]
  )

  const addFavorite = useCallback(
    async (reportId: string, reportName: string, configuration: any = {}) => {
      try {
        const response = await fetch('/api/reports/favorites', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            reportId,
            reportName,
            savedConfiguration: configuration,
          }),
        })

        const result = await response.json()

        if (!response.ok) {
          throw new Error(result.error || 'Failed to add favorite')
        }

        // Add to local state
        setFavorites(prev => [...prev, result.data])
      } catch (err) {
        console.error('Error adding favorite:', err)
        throw err
      }
    },
    []
  )

  const removeFavorite = useCallback(
    async (reportId: string) => {
      try {
        const favorite = favorites.find(f => f.report_id === reportId)
        if (!favorite) {
          throw new Error('Favorite not found')
        }

        const response = await fetch(`/api/reports/favorites/${favorite.id}`, {
          method: 'DELETE',
        })

        const result = await response.json()

        if (!response.ok) {
          throw new Error(result.error || 'Failed to remove favorite')
        }

        // Remove from local state
        setFavorites(prev => prev.filter(f => f.id !== favorite.id))
      } catch (err) {
        console.error('Error removing favorite:', err)
        throw err
      }
    },
    [favorites]
  )

  const updateFavorite = useCallback(
    async (favoriteId: string, updates: Partial<FavoriteReport>) => {
      try {
        const response = await fetch(`/api/reports/favorites/${favoriteId}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(updates),
        })

        const result = await response.json()

        if (!response.ok) {
          throw new Error(result.error || 'Failed to update favorite')
        }

        // Update local state
        setFavorites(prev =>
          prev.map(f => (f.id === favoriteId ? { ...f, ...result.data } : f))
        )
      } catch (err) {
        console.error('Error updating favorite:', err)
        throw err
      }
    },
    []
  )

  const shareFavorite = useCallback(
    async (favoriteId: string, userIds: string[], teamIds: string[] = []) => {
      try {
        const response = await fetch(`/api/reports/favorites/${favoriteId}/share`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            sharedWithUserIds: userIds,
            sharedWithTeamIds: teamIds,
            accessLevel: 'view',
          }),
        })

        const result = await response.json()

        if (!response.ok) {
          throw new Error(result.error || 'Failed to share favorite')
        }

        // Refresh favorites to get updated sharing status
        await fetchFavorites()
      } catch (err) {
        console.error('Error sharing favorite:', err)
        throw err
      }
    },
    [fetchFavorites]
  )

  const unshareFavorite = useCallback(
    async (favoriteId: string) => {
      try {
        const response = await fetch(`/api/reports/favorites/${favoriteId}/share`, {
          method: 'DELETE',
        })

        const result = await response.json()

        if (!response.ok) {
          throw new Error(result.error || 'Failed to unshare favorite')
        }

        // Refresh favorites to get updated sharing status
        await fetchFavorites()
      } catch (err) {
        console.error('Error unsharing favorite:', err)
        throw err
      }
    },
    [fetchFavorites]
  )

  return {
    favorites,
    loading,
    error,
    isFavorite,
    addFavorite,
    removeFavorite,
    updateFavorite,
    shareFavorite,
    unshareFavorite,
    refreshFavorites: fetchFavorites,
  }
}
