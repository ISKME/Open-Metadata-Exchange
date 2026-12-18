import createCache, { type EmotionCache } from '@emotion/cache';
import { CacheProvider } from '@emotion/react';
import ScopedCssBaseline from '@mui/material/ScopedCssBaseline';
import { ThemeProvider } from '@mui/material/styles';
import { useState } from 'react';
import { RouterProvider } from 'react-router';
import { ApiProvider } from '@/api';
import { createOmeTheme } from '@/shared/theme';
import type { LayoutOptions } from './layout/AppLayout';
import { createAppRouter } from './router';

export interface AppProps {
  basePath: string;
  apiUrl: string;
  layout: LayoutOptions;
  nonce?: string;
}

// Emotion never removes its styles, so a mount after an unmount reuses the cache instead of adding
// them again. Its own key keeps them apart from a CMS page that also uses Emotion.
const styleCaches = new Map<string | undefined, EmotionCache>();

function styleCacheFor(nonce: string | undefined): EmotionCache {
  let cache = styleCaches.get(nonce);
  if (!cache) {
    cache = createCache({ key: 'ome', nonce });
    styleCaches.set(nonce, cache);
  }
  return cache;
}

export function App({ basePath, apiUrl, layout, nonce }: AppProps) {
  const [router] = useState(() => createAppRouter(basePath, layout));
  const [theme] = useState(createOmeTheme);
  return (
    <CacheProvider value={styleCacheFor(nonce)}>
      <ThemeProvider theme={theme}>
        <ScopedCssBaseline>
          <ApiProvider apiUrl={apiUrl}>
            <RouterProvider router={router} />
          </ApiProvider>
        </ScopedCssBaseline>
      </ThemeProvider>
    </CacheProvider>
  );
}
