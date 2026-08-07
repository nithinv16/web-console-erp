'use client'

import React, { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { ThemeProvider } from '@mui/material/styles'
import CssBaseline from '@mui/material/CssBaseline'
import { getTheme, ThemeMode } from '@/theme'

const ColorModeContext = createContext<{ mode: ThemeMode; toggleColorMode: () => void }>({
  mode: 'light',
  toggleColorMode: () => {},
})

export const useColorMode = () => useContext(ColorModeContext)

export function ColorModeProvider({ children }: { children: React.ReactNode }) {
  const [mode, setMode] = useState<ThemeMode>('light')

  useEffect(() => {
    try {
      if (localStorage.getItem('dukaaon-theme') === 'dark') setMode('dark')
    } catch {}
  }, [])

  useEffect(() => {
    document.documentElement.classList.toggle('dark', mode === 'dark')
    try {
      localStorage.setItem('dukaaon-theme', mode)
    } catch {}
  }, [mode])

  const value = useMemo(
    () => ({ mode, toggleColorMode: () => setMode(m => (m === 'light' ? 'dark' : 'light')) }),
    [mode]
  )
  const theme = useMemo(() => getTheme(mode), [mode])

  return (
    <ColorModeContext.Provider value={value}>
      <ThemeProvider theme={theme}>
        <CssBaseline />
        {children}
      </ThemeProvider>
    </ColorModeContext.Provider>
  )
}
