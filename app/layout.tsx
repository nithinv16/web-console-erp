import type { Metadata, Viewport } from 'next'
import localFont from 'next/font/local'
import EmotionCacheProvider from '@/components/providers/EmotionCacheProvider'
import { Toaster } from 'react-hot-toast'
import { AuthProvider } from '@/contexts/AuthContext'
import { OrderNotificationProvider } from '@/contexts/OrderNotificationContext'
import { LanguageProvider } from '@/contexts/LanguageContext'
import { ColorModeProvider } from '@/contexts/ColorModeContext'
import PWAInstallPrompt from '@/components/common/PWAInstallPrompt'
import OnlineStatusIndicator from '@/components/common/OnlineStatusIndicator'
import GlobalSyncStatus from '@/components/common/GlobalSyncStatus'
import HydrationMonitorProvider from '@/components/common/HydrationMonitorProvider'
import './globals.css'

// Self-hosted (latin, variable weight; SIL Open Font License). next/font/google downloads
// the fonts during `next build`, and on 22 Dec 2026 Google's response on the Amplify
// build machine broke that loader, failing every deploy.
const outfit = localFont({ src: './fonts/outfit-latin-var.woff2', weight: '100 900', variable: '--font-heading', display: 'swap' })
const plexSans = localFont({ src: './fonts/ibm-plex-sans-latin-var.woff2', weight: '100 700', variable: '--font-body', display: 'swap' })

export const metadata: Metadata = {
  // Absolute base for Open Graph / Twitter image URLs (otherwise they point at localhost).
  metadataBase: new URL((process.env.NEXT_PUBLIC_SITE_URL || 'https://seller.dukaaon.in').replace(/\/$/, '')),
  title: 'DukaaOn ERP System',
  description: 'Comprehensive ERP System for Wholesalers, Distributors, and Manufacturers',
  manifest: '/manifest.json',
  icons: {
    icon: '/icons/icon.svg',
    apple: '/icons/icon.svg',
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'DukaaOn ERP',
  },
  formatDetection: {
    telephone: false,
  },
}

export const viewport: Viewport = {
  themeColor: '#1976d2',
  width: 'device-width',
  initialScale: 1,
  // maximumScale removed to support accessibility zoom requirements (WCAG 2.1 Success Criterion 1.4.4)
  // Users must be able to zoom up to 200% without loss of content or functionality
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="manifest" href="/manifest.json" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <meta name="apple-mobile-web-app-title" content="DukaaOn ERP" />
      </head>
      <body className={`${outfit.variable} ${plexSans.variable}`} suppressHydrationWarning>
        {/* Dark mode detection before hydration */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{if(localStorage.getItem('dukaaon-theme')==='dark')document.documentElement.classList.add('dark')}catch(e){}`,
          }}
        />
        {/* Script to remove browser extension attributes before React hydrates */}
        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function() {
                if (typeof window === 'undefined') return;
                const attrs = ['fdprocessedid', 'data-new-gr-c-s-check-loaded', 'data-gr-ext-installed', 'data-lastpass-icon-root', 'data-lastpass-root', 'data-gramm', 'data-gramm_editor', 'data-gramm_id'];
                function cleanup() {
                  attrs.forEach(function(attr) {
                    try {
                      document.querySelectorAll('[' + attr + ']').forEach(function(el) {
                        try { el.removeAttribute(attr); } catch(e) {}
                      });
                    } catch(e) {}
                  });
                }
                // Run immediately - before React loads
                cleanup();
                // Run multiple times with different strategies
                if (document.readyState === 'loading') {
                  document.addEventListener('DOMContentLoaded', cleanup);
                } else {
                  cleanup();
                }
                // Run before React hydration
                setTimeout(cleanup, 0);
                setTimeout(cleanup, 1);
                setTimeout(cleanup, 5);
                setTimeout(cleanup, 10);
                setTimeout(cleanup, 25);
                setTimeout(cleanup, 50);
                setTimeout(cleanup, 100);
                // Use MutationObserver to catch attributes as they're added
                if (typeof MutationObserver !== 'undefined') {
                  var observer = new MutationObserver(function(mutations) {
                    mutations.forEach(function(mutation) {
                      if (mutation.type === 'attributes') {
                        var target = mutation.target;
                        attrs.forEach(function(attr) {
                          try {
                            if (target.hasAttribute && target.hasAttribute(attr)) {
                              target.removeAttribute(attr);
                            }
                          } catch(e) {}
                        });
                      }
                      mutation.addedNodes.forEach(function(node) {
                        if (node.nodeType === 1) {
                          attrs.forEach(function(attr) {
                            try {
                              if (node.hasAttribute && node.hasAttribute(attr)) {
                                node.removeAttribute(attr);
                              }
                              var children = node.querySelectorAll('[' + attr + ']');
                              children.forEach(function(child) {
                                try { child.removeAttribute(attr); } catch(e) {}
                              });
                            } catch(e) {}
                          });
                        }
                      });
                    });
                  });
                  observer.observe(document.documentElement, {
                    attributes: true,
                    childList: true,
                    subtree: true,
                    attributeFilter: attrs
                  });
                }
              })();
            `,
          }}
        />
        <HydrationMonitorProvider />
        <EmotionCacheProvider>
          <ColorModeProvider>
            <AuthProvider>
              <LanguageProvider>
                <OrderNotificationProvider>
                  {children}
                  <PWAInstallPrompt variant="snackbar" autoShow delay={5000} />
                  <OnlineStatusIndicator showSnackbar persistent />
                  <GlobalSyncStatus />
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
              </LanguageProvider>
            </AuthProvider>
          </ColorModeProvider>
        </EmotionCacheProvider>
      </body>
    </html>
  )
}