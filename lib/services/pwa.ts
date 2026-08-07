// @ts-nocheck
/**
 * PWA Service
 * Handles Progressive Web App functionality including service worker registration,
 * install prompts, and offline detection
 */

export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{
    outcome: 'accepted' | 'dismissed';
    platform: string;
  }>;
  prompt(): Promise<void>;
}

class PWAService {
  private deferredPrompt: BeforeInstallPromptEvent | null = null;
  private isInstallable = false;
  private installPromptListeners: Array<(canInstall: boolean) => void> = [];
  private onlineStatusListeners: Array<(isOnline: boolean) => void> = [];

  /**
   * Initialize PWA service
   */
  async initialize(): Promise<void> {
    if (typeof window === 'undefined') {
      return;
    }

    // Register service worker
    await this.registerServiceWorker();

    // Setup install prompt listener
    this.setupInstallPrompt();

    // Setup online/offline listeners
    this.setupOnlineStatusListeners();

    // Check if already installed
    this.checkIfInstalled();
  }

  /**
   * Register service worker
   */
  private async registerServiceWorker(): Promise<void> {
    if ('serviceWorker' in navigator) {
      try {
        const registration = await navigator.serviceWorker.register('/sw.js', {
          scope: '/',
        });

        console.log('[PWA] Service Worker registered:', registration.scope);

        // Check for updates
        registration.addEventListener('updatefound', () => {
          const newWorker = registration.installing;
          if (newWorker) {
            newWorker.addEventListener('statechange', () => {
              if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
                // New service worker available
                console.log('[PWA] New service worker available');
                this.notifyUpdate();
              }
            });
          }
        });

        // Check for updates periodically
        setInterval(() => {
          registration.update();
        }, 60 * 60 * 1000); // Check every hour
      } catch (error) {
        console.error('[PWA] Service Worker registration failed:', error);
      }
    }
  }

  /**
   * Setup install prompt listener
   */
  private setupInstallPrompt(): void {
    window.addEventListener('beforeinstallprompt', (e: Event) => {
      e.preventDefault();
      this.deferredPrompt = e as BeforeInstallPromptEvent;
      this.isInstallable = true;
      this.notifyInstallPromptListeners(true);
      console.log('[PWA] Install prompt available');
    });

    window.addEventListener('appinstalled', () => {
      console.log('[PWA] App installed');
      this.deferredPrompt = null;
      this.isInstallable = false;
      this.notifyInstallPromptListeners(false);
    });
  }

  /**
   * Setup online/offline status listeners
   */
  private setupOnlineStatusListeners(): void {
    window.addEventListener('online', () => {
      console.log('[PWA] Back online');
      this.notifyOnlineStatusListeners(true);
    });

    window.addEventListener('offline', () => {
      console.log('[PWA] Gone offline');
      this.notifyOnlineStatusListeners(false);
    });
  }

  /**
   * Check if app is already installed
   */
  private checkIfInstalled(): void {
    if (window.matchMedia('(display-mode: standalone)').matches) {
      console.log('[PWA] App is running in standalone mode');
      this.isInstallable = false;
    }
  }

  /**
   * Show install prompt
   */
  async showInstallPrompt(): Promise<boolean> {
    if (!this.deferredPrompt) {
      console.warn('[PWA] Install prompt not available');
      return false;
    }

    try {
      await this.deferredPrompt.prompt();
      const { outcome } = await this.deferredPrompt.userChoice;
      
      console.log(`[PWA] User ${outcome} the install prompt`);
      
      if (outcome === 'accepted') {
        this.deferredPrompt = null;
        this.isInstallable = false;
        this.notifyInstallPromptListeners(false);
        return true;
      }
      
      return false;
    } catch (error) {
      console.error('[PWA] Error showing install prompt:', error);
      return false;
    }
  }

  /**
   * Check if app can be installed
   */
  canInstall(): boolean {
    return this.isInstallable;
  }

  /**
   * Check if app is installed
   */
  isInstalled(): boolean {
    return window.matchMedia('(display-mode: standalone)').matches;
  }

  /**
   * Check if online
   */
  isOnline(): boolean {
    return navigator.onLine;
  }

  /**
   * Subscribe to install prompt availability changes
   */
  onInstallPromptChange(callback: (canInstall: boolean) => void): () => void {
    this.installPromptListeners.push(callback);
    
    // Immediately call with current state
    callback(this.isInstallable);
    
    // Return unsubscribe function
    return () => {
      this.installPromptListeners = this.installPromptListeners.filter(
        (listener) => listener !== callback
      );
    };
  }

  /**
   * Subscribe to online status changes
   */
  onOnlineStatusChange(callback: (isOnline: boolean) => void): () => void {
    this.onlineStatusListeners.push(callback);
    
    // Immediately call with current state
    callback(this.isOnline());
    
    // Return unsubscribe function
    return () => {
      this.onlineStatusListeners = this.onlineStatusListeners.filter(
        (listener) => listener !== callback
      );
    };
  }

  /**
   * Notify install prompt listeners
   */
  private notifyInstallPromptListeners(canInstall: boolean): void {
    this.installPromptListeners.forEach((listener) => listener(canInstall));
  }

  /**
   * Notify online status listeners
   */
  private notifyOnlineStatusListeners(isOnline: boolean): void {
    this.onlineStatusListeners.forEach((listener) => listener(isOnline));
  }

  /**
   * Notify about service worker update
   */
  private notifyUpdate(): void {
    // You can implement a custom notification here
    if (confirm('A new version is available! Reload to update?')) {
      window.location.reload();
    }
  }

  /**
   * Update service worker
   */
  async updateServiceWorker(): Promise<void> {
    if ('serviceWorker' in navigator) {
      const registration = await navigator.serviceWorker.getRegistration();
      if (registration) {
        await registration.update();
      }
    }
  }

  /**
   * Unregister service worker (for testing/debugging)
   */
  async unregisterServiceWorker(): Promise<void> {
    if ('serviceWorker' in navigator) {
      const registration = await navigator.serviceWorker.getRegistration();
      if (registration) {
        await registration.unregister();
        console.log('[PWA] Service Worker unregistered');
      }
    }
  }

  /**
   * Cache specific URLs
   */
  async cacheUrls(urls: string[]): Promise<void> {
    if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
      navigator.serviceWorker.controller.postMessage({
        type: 'CACHE_URLS',
        urls,
      });
    }
  }

  /**
   * Get cache size
   */
  async getCacheSize(): Promise<number> {
    if ('caches' in window) {
      const cacheNames = await caches.keys();
      let totalSize = 0;

      for (const cacheName of cacheNames) {
        const cache = await caches.open(cacheName);
        const keys = await cache.keys();
        
        for (const request of keys) {
          const response = await cache.match(request);
          if (response) {
            const blob = await response.blob();
            totalSize += blob.size;
          }
        }
      }

      return totalSize;
    }

    return 0;
  }

  /**
   * Clear all caches
   */
  async clearCaches(): Promise<void> {
    if ('caches' in window) {
      const cacheNames = await caches.keys();
      await Promise.all(cacheNames.map((cacheName) => caches.delete(cacheName)));
      console.log('[PWA] All caches cleared');
    }
  }
}

// Export singleton instance
export const pwaService = new PWAService();

// Auto-initialize on client side
if (typeof window !== 'undefined') {
  pwaService.initialize();
}
