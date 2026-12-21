'use client'

/**
 * Mobile-app hand-off page.
 *
 * The mobile app opens `/auth/sso#access_token=...&refresh_token=...&type=sso`. The tokens
 * are consumed by AuthContext (handleSSOLogin), which only accepts them on this path, only
 * when they were issued by this Supabase project, and only after confirmation when a
 * different account is already signed in. This page just waits for that and moves on.
 */

import React, { Suspense, useEffect, useState } from 'react'
import { Box, Button, CircularProgress, Typography } from '@mui/material'
import { useRouter, useSearchParams } from 'next/navigation'
import { useAuth } from '@/contexts/AuthContext'

/** Only same-origin relative paths, so the hand-off cannot be turned into an open redirect. */
function safeNext(raw: string | null): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//') || raw.startsWith('/\\')) {
    return '/dashboard'
  }
  return raw
}

function SsoHandoff() {
  const { user, loading } = useAuth()
  const router = useRouter()
  const searchParams = useSearchParams()
  const [timedOut, setTimedOut] = useState(false)
  const next = safeNext(searchParams.get('next'))

  useEffect(() => {
    if (!loading && user) router.replace(next)
  }, [loading, user, next, router])

  useEffect(() => {
    const id = setTimeout(() => setTimedOut(true), 10000)
    return () => clearTimeout(id)
  }, [])

  const failed = (!loading && !user) || timedOut

  return (
    <Box
      sx={{
        minHeight: '60vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 2,
        p: 3,
        textAlign: 'center',
      }}
    >
      {failed && !user ? (
        <>
          <Typography variant="h6">This sign-in link could not be used</Typography>
          <Typography color="text.secondary">
            It may have expired or been opened outside the DukaaOn app. Sign in with your phone
            number instead.
          </Typography>
          <Button variant="contained" onClick={() => router.replace('/login')}>
            Go to login
          </Button>
        </>
      ) : (
        <>
          <CircularProgress />
          <Typography>Signing you in…</Typography>
        </>
      )}
    </Box>
  )
}

export default function SsoPage() {
  return (
    <Suspense fallback={null}>
      <SsoHandoff />
    </Suspense>
  )
}
