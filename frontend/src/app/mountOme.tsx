import { StrictMode, startTransition } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import type { LayoutOptions } from './layout/AppLayout';

interface CommonOptions {
  basePath?: string;
  apiUrl?: string;
  nonce?: string;
}

export type MountOptions = CommonOptions &
  ({ embedded: true; cmsUrl?: undefined } | { embedded?: false; cmsUrl?: string });

// Throws instead of ignoring a value: the options may come from plain JavaScript on a CMS page
function layoutFrom(options: MountOptions): LayoutOptions {
  const embedded = options.embedded ?? false;
  if (typeof embedded !== 'boolean') throw new Error(`mountOme: embedded must be true or false, got "${embedded}"`);
  const cmsUrl = 'cmsUrl' in options ? options.cmsUrl : undefined;
  if (embedded) {
    if (cmsUrl !== undefined) {
      throw new Error('mountOme: cmsUrl has no use with embedded, a CMS page has no footer of OME');
    }
    return { embedded };
  }
  if (cmsUrl !== undefined && !isWebUrl(cmsUrl)) {
    throw new Error(`mountOme: cmsUrl must be a full http(s) URL, got "${cmsUrl}"`);
  }
  return { embedded, cmsUrl };
}

function isWebUrl(value: string): boolean {
  return URL.canParse(value) && ['http:', 'https:'].includes(new URL(value).protocol);
}

export function mountOme(container: HTMLElement, options: MountOptions = {}): () => void {
  const { basePath = '/', apiUrl = '/', nonce } = options;
  // The router matches no route at all for a base path without its leading slash
  if (!basePath.startsWith('/')) throw new Error(`mountOme: basePath must start with /, got "${basePath}"`);
  if (!apiUrl.startsWith('/') && !isWebUrl(apiUrl)) {
    throw new Error(`mountOme: apiUrl must start with / or be a full http(s) URL, got "${apiUrl}"`);
  }
  if (nonce !== undefined && typeof nonce !== 'string') throw new Error(`mountOme: nonce must be text, got "${nonce}"`);
  const layout = layoutFrom(options);
  const root = createRoot(container);
  // A transition lets React split the first render into short tasks, so the main thread stays free
  // for a tap and the page stays under the total blocking time budget of Lighthouse
  startTransition(() => {
    root.render(
      <StrictMode>
        <App basePath={basePath} apiUrl={apiUrl} layout={layout} nonce={nonce} />
      </StrictMode>,
    );
  });
  return () => root.unmount();
}
