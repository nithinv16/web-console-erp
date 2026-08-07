'use client';

import * as React from 'react';
import { useServerInsertedHTML } from 'next/navigation';
import { CacheProvider } from '@emotion/react';
import createCache from '@emotion/cache';

/**
 * Emotion Cache Provider - Manual implementation
 * 
 * Workaround for Material-UI v6.5.0 AppRouterCacheProvider function serialization issue.
 * Based on Next.js 15 + Emotion official pattern.
 */
export default function EmotionCacheProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [cache] = React.useState(() =>
    createCache({
      key: 'mui',
      prepend: true,
    })
  );

  useServerInsertedHTML(() => {
    return (
      <style
        data-emotion={`${cache.key} ${Object.keys(cache.inserted).join(' ')}`}
        dangerouslySetInnerHTML={{
          __html: Object.values(cache.inserted).join(' '),
        }}
      />
    );
  });

  return <CacheProvider value={cache}>{children}</CacheProvider>;
}

