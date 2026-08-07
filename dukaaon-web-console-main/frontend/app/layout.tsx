import type { Metadata } from 'next'
import { Outfit, IBM_Plex_Sans } from 'next/font/google'
import { AppRouterCacheProvider } from '@mui/material-nextjs/v14-appRouter'
import { Toaster } from 'react-hot-toast'
import { AuthProvider } from '@/contexts/AuthContext'
import { OrderNotificationProvider } from '@/contexts/OrderNotificationContext'
import { ColorModeProvider } from '@/contexts/ColorModeContext'
import './globals.css'

const outfit = Outfit({ subsets: ['latin'], variable: '--font-heading', display: 'swap' })
const plexSans = IBM_Plex_Sans({ subsets: ['latin'], weight: ['400', '500', '600', '700'], variable: '--font-body', display: 'swap' })

export const metadata: Metadata = {
  title: 'DukaaOn Seller Console',
  description: 'Seller console for wholesalers, distributors, and manufacturers',
  colorScheme: 'light dark',
  icons: {
    icon: '/favicon.ico',
  },
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${outfit.variable} ${plexSans.variable}`}>
        <script
          dangerouslySetInnerHTML={{
            __html: `try{if(localStorage.getItem('dukaaon-theme')==='dark')document.documentElement.classList.add('dark')}catch(e){}`,
          }}
        />
        <AppRouterCacheProvider>
          <ColorModeProvider>
            <AuthProvider>
              <OrderNotificationProvider>
                {children}
              </OrderNotificationProvider>
              <Toaster
                position="top-right"
                toastOptions={{
                  duration: 4000,
                  style: {
                    background: '#0A0B10',
                    color: '#fff',
                    borderRadius: '10px',
                    border: '1px solid rgba(255,255,255,0.12)',
                    fontSize: '0.85rem',
                  },
                  success: {
                    duration: 3000,
                    iconTheme: {
                      primary: '#32D74B',
                      secondary: '#fff',
                    },
                  },
                  error: {
                    duration: 4000,
                    iconTheme: {
                      primary: '#FF453A',
                      secondary: '#fff',
                    },
                  },
                }}
              />
            </AuthProvider>
          </ColorModeProvider>
        </AppRouterCacheProvider>
      </body>
    </html>
  )
}
