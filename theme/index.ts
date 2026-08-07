'use client'
import { createTheme, Theme } from '@mui/material/styles'

const heading = 'var(--font-heading), "Outfit", sans-serif'
const body = 'var(--font-body), "IBM Plex Sans", sans-serif'

export type ThemeMode = 'light' | 'dark'

export function getTheme(mode: ThemeMode): Theme {
  const dark = mode === 'dark'
  const c = dark
    ? {
        bg: '#0A0B10', paper: '#12141C',
        textPrimary: '#FFFFFF', textSecondary: '#A1A1AA', textDisabled: '#52525B',
        divider: '#27272A', primary: '#FFFFFF', primaryContrast: '#0A0B10',
        headBg: '#161923', cellBorder: '#1E212C', skeleton: '#1C1F2B',
        success: '#32D74B', warning: '#FFD60A', error: '#FF453A',
      }
    : {
        bg: '#F4F7F9', paper: '#FFFFFF',
        textPrimary: '#0A0B10', textSecondary: '#5C6A7B', textDisabled: '#94A3B8',
        divider: '#E2E8F0', primary: '#0A0A0A', primaryContrast: '#FFFFFF',
        headBg: '#EEF2F6', cellBorder: '#EDF1F5', skeleton: '#E7ECF1',
        success: '#34C759', warning: '#F5A700', error: '#FF3B30',
      }

  return createTheme({
    palette: {
      mode,
      primary: { main: c.primary, contrastText: c.primaryContrast },
      secondary: { main: '#00E5FF', contrastText: '#0A0B10' },
      success: { main: c.success },
      warning: { main: c.warning },
      error: { main: c.error },
      info: { main: '#00B8D4' },
      background: { default: c.bg, paper: c.paper },
      text: { primary: c.textPrimary, secondary: c.textSecondary, disabled: c.textDisabled },
      divider: c.divider,
    },
    typography: {
      fontFamily: body,
      h1: { fontFamily: heading, fontSize: '2.5rem', fontWeight: 800, lineHeight: 1.05, letterSpacing: '-0.03em' },
      h2: { fontFamily: heading, fontSize: '2rem', fontWeight: 800, lineHeight: 1.15, letterSpacing: '-0.02em' },
      h3: { fontFamily: heading, fontSize: '1.75rem', fontWeight: 700, lineHeight: 1.2, letterSpacing: '-0.02em' },
      h4: { fontFamily: heading, fontSize: '1.5rem', fontWeight: 800, lineHeight: 1.2, letterSpacing: '-0.02em' },
      h5: { fontFamily: heading, fontSize: '1.25rem', fontWeight: 700, lineHeight: 1.35, letterSpacing: '-0.01em' },
      h6: { fontFamily: heading, fontSize: '1.05rem', fontWeight: 600, lineHeight: 1.4, letterSpacing: '-0.01em' },
      subtitle1: { fontWeight: 600 },
      subtitle2: { fontWeight: 600 },
      body1: { fontSize: '0.95rem', lineHeight: 1.6 },
      body2: { fontSize: '0.85rem', lineHeight: 1.55 },
      caption: { fontSize: '0.75rem', lineHeight: 1.5 },
      overline: { fontSize: '0.68rem', fontWeight: 700, letterSpacing: '0.2em', textTransform: 'uppercase' },
      button: { textTransform: 'none', fontWeight: 700, letterSpacing: '0.01em' },
    },
    shape: { borderRadius: 12 },
    shadows: [
      'none',
      '0 1px 2px rgba(10,11,16,0.05)',
      '0 1px 3px rgba(10,11,16,0.07)',
      '0 2px 6px rgba(10,11,16,0.07)',
      '0 4px 12px rgba(10,11,16,0.09)',
      '0 6px 16px rgba(10,11,16,0.09)',
      '0 8px 24px rgba(10,11,16,0.11)',
      '0 10px 28px rgba(10,11,16,0.11)',
      '0 12px 32px rgba(10,11,16,0.13)',
      ...Array(16).fill('0 12px 32px rgba(10,11,16,0.13)'),
    ] as any,
    components: {
      MuiButton: {
        styleOverrides: {
          root: {
            borderRadius: 10,
            padding: '8px 18px',
            fontSize: '0.875rem',
            transition: 'transform 0.15s ease, box-shadow 0.15s ease, background-color 0.2s ease, border-color 0.2s ease',
          },
          contained: {
            boxShadow: '3px 3px 0 #00E5FF',
            '&:hover': {
              boxShadow: '4px 4px 0 #00E5FF',
              transform: 'translate(-1px, -1px)',
              backgroundColor: c.primary,
            },
            '&:active': { transform: 'translate(2px, 2px)', boxShadow: '0px 0px 0 #00E5FF' },
            '&.Mui-disabled': { boxShadow: 'none' },
          },
          outlined: {
            borderColor: c.divider,
            '&:hover': { borderColor: '#00B8D4', backgroundColor: 'rgba(0,229,255,0.06)' },
          },
        },
      },
      MuiCard: {
        styleOverrides: {
          root: {
            borderRadius: 16,
            border: '1px solid var(--card-border)',
            backgroundColor: 'var(--surface)',
            boxShadow: 'var(--shadow-neu)',
            backgroundImage: 'none',
            transition: 'box-shadow 0.25s ease, transform 0.25s ease, border-color 0.2s ease',
          },
        },
      },
      MuiPaper: {
        styleOverrides: {
          root: { borderRadius: 12, backgroundImage: 'none' },
        },
      },
      MuiCardContent: {
        styleOverrides: {
          root: { padding: 20, '&:last-child': { paddingBottom: 20 } },
        },
      },
      MuiTableCell: {
        styleOverrides: {
          root: { borderBottom: `1px solid ${c.cellBorder}`, padding: '10px 14px' },
          head: {
            fontSize: '0.68rem',
            textTransform: 'uppercase',
            letterSpacing: '0.14em',
            fontWeight: 700,
            color: c.textSecondary,
            backgroundColor: c.headBg,
            borderBottom: `1px solid ${c.divider}`,
            whiteSpace: 'nowrap',
          },
        },
      },
      MuiTableRow: {
        styleOverrides: {
          root: {
            transition: 'background-color 0.15s ease',
            '&.MuiTableRow-hover:hover': { backgroundColor: 'rgba(0,229,255,0.06)' },
          },
        },
      },
      MuiTextField: {
        styleOverrides: {
          root: {
            '& .MuiOutlinedInput-root': {
              borderRadius: 10,
              transition: 'box-shadow 0.15s ease',
              '& fieldset': { borderColor: c.divider },
              '&:hover fieldset': { borderColor: dark ? '#3F4451' : '#B8C4CF' },
              '&.Mui-focused': { boxShadow: '0 0 0 3px rgba(0,229,255,0.22)' },
              '&.Mui-focused fieldset': { borderColor: '#00B8D4', borderWidth: 1 },
            },
          },
        },
      },
      MuiChip: {
        styleOverrides: {
          root: { borderRadius: 6, fontWeight: 600, fontSize: '0.72rem' },
        },
      },
      MuiTabs: {
        styleOverrides: {
          indicator: { height: 3, borderRadius: 3, backgroundColor: '#00B8D4' },
        },
      },
      MuiTab: {
        styleOverrides: {
          root: { fontWeight: 600, minHeight: 44, '&.Mui-selected': { color: c.textPrimary } },
        },
      },
      MuiLinearProgress: {
        styleOverrides: {
          root: { borderRadius: 99, backgroundColor: dark ? '#1E212C' : '#E6EBF1' },
          bar: { borderRadius: 99 },
        },
      },
      MuiToggleButton: {
        styleOverrides: {
          root: {
            textTransform: 'none',
            fontWeight: 600,
            borderColor: c.divider,
            color: c.textSecondary,
            '&.Mui-selected': { backgroundColor: 'rgba(0,229,255,0.14)', color: c.textPrimary },
          },
        },
      },
      MuiDialog: {
        styleOverrides: {
          paper: {
            borderRadius: 16,
            border: `1px solid ${c.divider}`,
            backgroundColor: c.paper,
            boxShadow: 'var(--shadow-glass)',
          },
        },
      },
      MuiAppBar: {
        styleOverrides: {
          root: { boxShadow: 'none' },
        },
      },
      MuiDrawer: {
        styleOverrides: {
          paper: { borderRight: 'none' },
        },
      },
      MuiMenu: {
        styleOverrides: {
          paper: { border: `1px solid ${c.divider}`, boxShadow: 'var(--shadow-glass)' },
        },
      },
      MuiTooltip: {
        styleOverrides: {
          tooltip: {
            backgroundColor: dark ? '#E4E4E7' : '#0A0B10',
            color: dark ? '#0A0B10' : '#FFFFFF',
            fontSize: '0.72rem',
            borderRadius: 6,
            padding: '6px 10px',
            fontWeight: 600,
          },
        },
      },
      MuiSkeleton: {
        styleOverrides: {
          root: { backgroundColor: c.skeleton },
        },
      },
    },
  })
}

const theme = getTheme('light')
export default theme
