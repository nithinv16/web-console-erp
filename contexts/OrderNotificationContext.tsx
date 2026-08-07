'use client'

import React, { createContext, useContext, useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase'
import { useAuth } from './AuthContext'

interface OrderNotificationContextType {
  newOrdersCount: number
  markOrdersAsViewed: () => void
  refreshOrderCount: () => void
}

const OrderNotificationContext = createContext<OrderNotificationContextType | undefined>(undefined)

export function OrderNotificationProvider({ children }: { children: React.ReactNode }) {
  const [newOrdersCount, setNewOrdersCount] = useState(0)
  const { user } = useAuth()
  const supabase = createClient()

  const fetchNewOrdersCount = async () => {
    if (!user?.id) return

    try {
      // Get orders from the last 24 hours that are still pending
      const twentyFourHoursAgo = new Date()
      twentyFourHoursAgo.setHours(twentyFourHoursAgo.getHours() - 24)

      const { data, error } = await supabase
        .from('orders')
        .select('id')
        .eq('seller_id', user.id)
        .eq('status', 'pending')
        .gte('created_at', twentyFourHoursAgo.toISOString())

      if (error) {
        console.error('Error fetching new orders count:', error)
        return
      }

      setNewOrdersCount(data?.length || 0)
    } catch (error) {
      console.error('Error in fetchNewOrdersCount:', error)
    }
  }

  const markOrdersAsViewed = () => {
    setNewOrdersCount(0)
  }

  const refreshOrderCount = () => {
    fetchNewOrdersCount()
  }

  useEffect(() => {
    // Don't set up subscription until user is confirmed
    if (!user?.id) return

    // Defer the initial fetch to not block render
    const fetchTimeout = setTimeout(() => {
      fetchNewOrdersCount()
    }, 1000) // Wait 1 second before fetching to allow page to render first

    // Defer the realtime subscription even more to prioritize initial load
    let channel: ReturnType<typeof supabase.channel> | null = null
    const subscriptionTimeout = setTimeout(() => {
      try {
        channel = supabase
          .channel('new-orders')
          .on(
            'postgres_changes',
            {
              event: 'INSERT',
              schema: 'public',
              table: 'orders',
              filter: `seller_id=eq.${user.id}`
            },
            (payload) => {
              console.log('New order received:', payload)
              fetchNewOrdersCount()
            }
          )
          .on(
            'postgres_changes',
            {
              event: 'UPDATE',
              schema: 'public',
              table: 'orders',
              filter: `seller_id=eq.${user.id}`
            },
            (payload) => {
              console.log('Order updated:', payload)
              fetchNewOrdersCount()
            }
          )
          .subscribe((status) => {
            if (status === 'CHANNEL_ERROR') {
              console.warn('Order notification channel error - realtime updates may not work')
            } else if (status === 'TIMED_OUT') {
              console.warn('Order notification subscription timed out - retrying in background')
            }
          })
      } catch (error) {
        console.warn('Failed to set up order notifications:', error)
      }
    }, 3000) // Wait 3 seconds before setting up realtime to prioritize initial page load

    return () => {
      clearTimeout(fetchTimeout)
      clearTimeout(subscriptionTimeout)
      if (channel) {
        supabase.removeChannel(channel)
      }
    }
  }, [user?.id])

  return (
    <OrderNotificationContext.Provider value={{
      newOrdersCount,
      markOrdersAsViewed,
      refreshOrderCount
    }}>
      {children}
    </OrderNotificationContext.Provider>
  )
}

export function useOrderNotifications() {
  const context = useContext(OrderNotificationContext)
  if (context === undefined) {
    throw new Error('useOrderNotifications must be used within an OrderNotificationProvider')
  }
  return context
}