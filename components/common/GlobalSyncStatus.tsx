'use client';

/**
 * Mounts the sync indicator app-wide so queued offline writes are flushed no matter which
 * page the user happens to have open when the connection returns. Previously
 * `SyncStatusIndicator` existed but was never rendered anywhere, so nothing triggered a
 * sync outside of the page that queued the write.
 *
 * Fixed to the bottom-left corner: `OnlineStatusIndicator` already occupies bottom-right
 * while offline.
 */

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { Box } from '@mui/material';
import SyncStatusIndicator from './SyncStatusIndicator';
import { initBackgroundSync } from '@/lib/services/background-sync';

export default function GlobalSyncStatus() {
  const pathname = usePathname();
  useEffect(() => {
    // Foreground drain triggers (tab refocus/visibility) and the SW wake-to-drain bridge,
    // on top of the online-event and 5-min-interval triggers SyncStatusIndicator has.
    return initBackgroundSync();
  }, []);
  // The rep app shows its own "to send" count; the console's badge means nothing there.
  if (pathname === '/rep' || pathname?.startsWith('/rep/')) return null;
  return (
    <Box
      sx={{
        position: 'fixed',
        bottom: 16,
        left: 16,
        zIndex: 1300,
      }}
    >
      {/*
        compact: a badge-only button. The full variant repeats the Online/Offline chip that
        OnlineStatusIndicator already shows.

        Snackbars are left on: they now only fire when a sync actually moved something, so
        this is the confirmation that queued offline edits reached the server rather than
        noise on every periodic check.
      */}
      <SyncStatusIndicator compact />
    </Box>
  );
}
