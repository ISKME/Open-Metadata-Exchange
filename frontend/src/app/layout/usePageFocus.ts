import { type RefObject, useEffect, useEffectEvent, useRef } from 'react';
import { useNavigationType } from 'react-router';

// Not on the first load, a redirect or within a page (the sections of My Library)
export function usePageFocus(mainRef: RefObject<HTMLElement | null>, pagePath: string) {
  const navigationType = useNavigationType();
  // An effect event, so a redirect within the page (My Library's index) cannot cancel the focus move
  const isRedirect = useEffectEvent(() => navigationType === 'REPLACE');
  const previousPageRef = useRef(pagePath);

  useEffect(() => {
    if (previousPageRef.current === pagePath) return;
    previousPageRef.current = pagePath;
    if (isRedirect()) return;
    const frame = requestAnimationFrame(() => focusPageStart(mainRef.current));
    return () => cancelAnimationFrame(frame);
  }, [pagePath, mainRef]);
}

function focusPageStart(main: HTMLElement | null) {
  if (!main) return;
  const heading = main.querySelector('h1');
  if (heading && !heading.hasAttribute('tabindex')) heading.setAttribute('tabindex', '-1');
  (heading ?? main).focus();
}
