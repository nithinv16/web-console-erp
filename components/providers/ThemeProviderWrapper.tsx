'use client';

import * as React from 'react';
import { ThemeProvider } from '@mui/material/styles';
import { createTheme, Theme } from '@mui/material/styles';

/**
 * Client-side Theme Provider Wrapper
 * 
 * Creates theme on the client side to avoid serializing
 * theme functions (like breakpoints) from server to client.
 */

// Theme configuration object (no functions yet)
const themeConfig: any = {
  palette: {
    mode: 'dark' as const,
    primary: {
      main: '#FF7D00', // Accent Primary
      light: '#FFB366',
      dark: '#E65100',
      contrastText: '#000000',
    },
    secondary: {
      main: '#9CA3AF', // Accent Secondary (Grey)
      light: '#D1D5DB',
      dark: '#6B7280',
      contrastText: '#000000',
    },
    background: {
      default: '#000000',
      paper: '#111111', // Obsidian Surface
    },
    text: {
      primary: '#EDEDED',
      secondary: '#9CA3AF',
    },
    error: {
      main: '#ef4444',
    },
    warning: {
      main: '#f59e0b',
    },
    success: {
      main: '#10b981',
    },
    divider: '#333333', // Obsidian Border
  },
  typography: {
    fontFamily: '"Inter", "Roboto", "Helvetica", "Arial", sans-serif',
    h1: { fontSize: '2.5rem', fontWeight: 600, letterSpacing: '-0.02em', color: '#EDEDED' },
    h2: { fontSize: '2rem', fontWeight: 600, letterSpacing: '-0.02em', color: '#EDEDED' },
    h3: { fontSize: '1.75rem', fontWeight: 600, letterSpacing: '-0.02em', color: '#EDEDED' },
    h4: { fontSize: '1.5rem', fontWeight: 600, letterSpacing: '-0.02em', color: '#EDEDED' },
    h5: { fontSize: '1.25rem', fontWeight: 600, letterSpacing: '-0.02em', color: '#EDEDED' },
    h6: { fontSize: '1rem', fontWeight: 600, letterSpacing: '-0.01em', color: '#EDEDED' },
    body1: { fontSize: '1rem', lineHeight: 1.5, color: '#9CA3AF' },
    body2: { fontSize: '0.875rem', lineHeight: 1.43, color: '#9CA3AF' },
    button: { textTransform: 'none' as const, fontWeight: 600 },
  },
  shape: {
    borderRadius: 6, // Tighter radius for technical feel
  },
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        body: {
          backgroundColor: '#000000',
          scrollbarColor: '#333 #000',
          '&::-webkit-scrollbar, & *::-webkit-scrollbar': {
            width: '6px',
            height: '6px',
          },
          '&::-webkit-scrollbar-thumb, & *::-webkit-scrollbar-thumb': {
            borderRadius: '3px',
            backgroundColor: '#333',
          },
        },
      },
    },
    MuiButton: {
      styleOverrides: {
        root: {
          borderRadius: 6,
          padding: '8px 16px',
          fontWeight: 600,
          textTransform: 'none',
        },
        contained: {
          boxShadow: 'none',
          color: '#000000',
          '&:hover': {
            boxShadow: '0 0 10px rgba(255, 125, 0, 0.4)',
            backgroundColor: '#ffffff',
          },
        },
        outlined: {
          borderColor: '#333333',
          color: '#9CA3AF',
          '&:hover': {
            borderColor: '#FF7D00',
            backgroundColor: 'rgba(255, 125, 0, 0.05)',
            color: '#FF7D00',
          },
        },
      },
    },
    MuiCard: {
      styleOverrides: {
        root: {
          backgroundColor: '#111111',
          border: '1px solid #333333',
          borderRadius: 8,
          boxShadow: 'none',
          backgroundImage: 'none', // Reset MUI paper gradient
        },
      },
    },
    MuiPaper: {
      styleOverrides: {
        root: {
          backgroundColor: '#111111',
          backgroundImage: 'none',
          borderColor: '#333333',
        },
        elevation1: { boxShadow: 'none', border: '1px solid #333333' },
        elevation2: { boxShadow: '0 4px 20px rgba(0,0,0,0.5)', border: '1px solid #333333' },
        rounded: { borderRadius: 8 },
      },
    },
    MuiDialog: {
      styleOverrides: {
        paper: {
          backgroundColor: '#111111',
          border: '1px solid #333333',
          borderRadius: 12,
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.5)',
        },
      },
    },
    MuiMenu: {
      styleOverrides: {
        paper: {
          backgroundColor: '#111111',
          border: '1px solid #333333',
          borderRadius: 8,
          boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.5)',
        }
      }
    },
    MuiTableCell: {
      styleOverrides: {
        root: {
          borderBottom: '1px solid #333333',
          color: '#9CA3AF',
          padding: '12px 16px',
        },
        head: {
          color: '#9CA3AF',
          fontWeight: 600,
          backgroundColor: '#111111',
          fontSize: '0.75rem',
          textTransform: 'uppercase',
          letterSpacing: '0.05em',
        },
      },
    },
    MuiTableRow: {
      styleOverrides: {
        root: {
          '&:hover': {
            backgroundColor: 'rgba(255, 255, 255, 0.03) !important',
          }
        }
      }
    },
    MuiInputBase: {
      styleOverrides: {
        root: {
          backgroundColor: '#0a0a0a',
        }
      }
    },
    MuiOutlinedInput: {
      styleOverrides: {
        root: {
          borderRadius: 6,
          backgroundColor: '#0a0a0a',
          '& fieldset': {
            borderColor: '#333333',
          },
          '&:hover fieldset': {
            borderColor: '#666666',
          },
          '&.Mui-focused fieldset': {
            borderColor: '#FF7D00',
            borderWidth: '1px',
          },
        },
        input: {
          color: '#EDEDED',
          '&::placeholder': {
            color: '#666666',
            opacity: 1,
          }
        }
      },
    },
    MuiChip: {
      styleOverrides: {
        root: {
          borderRadius: 6,
          fontWeight: 500,
          border: '1px solid transparent', // Default transparent border
        },
        outlined: {
          borderColor: '#333333',
          color: '#9CA3AF',
        }
      },
    },
    MuiDrawer: {
      styleOverrides: {
        paper: {
          backgroundColor: '#000000',
          borderRight: '1px solid #333333',
          color: '#EDEDED',
        },
      },
    },
    MuiDivider: {
      styleOverrides: {
        root: {
          borderColor: '#333333',
        }
      }
    },
    MuiListItemButton: {
      styleOverrides: {
        root: {
          '&:hover': {
            backgroundColor: 'rgba(255, 255, 255, 0.03)',
          },
          '&.Mui-selected': {
            backgroundColor: 'rgba(255, 125, 0, 0.1)',
            color: '#FF7D00',
            '&:hover': {
              backgroundColor: 'rgba(255, 125, 0, 0.15)',
            }
          }
        }
      }
    },
    MuiListItemIcon: {
      styleOverrides: {
        root: {
          color: '#666666', // Inactive icon color
          minWidth: 40,
          '.Mui-selected &': {
            color: '#FF7D00',
          }
        }
      }
    }
  },
};

export default function ThemeProviderWrapper({
  children,
}: {
  children: React.ReactNode;
}) {
  // Create theme inside component to avoid SSR/hydration issues
  // Use React.useMemo to ensure theme is stable across re-renders
  const theme = React.useMemo<Theme>(() => {
    return createTheme(themeConfig);
  }, []);

  return (
    <ThemeProvider theme={theme}>
      {children}
    </ThemeProvider>
  );
}

