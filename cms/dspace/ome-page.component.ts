import { isPlatformBrowser } from '@angular/common';
import { Component, inject, PLATFORM_ID, ViewEncapsulation } from '@angular/core';
import { UrlSegment } from '@angular/router';

export function omePath(segments: UrlSegment[]) {
  return segments[0]?.path === 'ome' ? { consumed: segments } : null;
}

// Browser only: Angular replaces the server-rendered page, so OME would start twice
@Component({
  selector: 'ds-ome-page',
  template: '@if (inBrowser) {<div data-ome data-base-path="/ome">Loading OME. If this stays, the OME node could not be reached.</div>}',
  // Not scoped: the page stretches the main of DSpace, so the background of OME reaches the footer
  // also when a page is short
  encapsulation: ViewEncapsulation.None,
  styles: `
    main:has(ds-ome-page) {
      display: flex;
      flex-direction: column;
      /* DSpace sets the margin with the my-cs utility class, which uses !important */
      margin-block: 0 !important;
    }
    main:has(ds-ome-page) > :has(ds-ome-page),
    ds-ome-page,
    ds-ome-page > [data-ome] {
      flex: 1 0 auto;
      display: flex;
      flex-direction: column;
    }
  `,
})
export class OmePageComponent {
  protected readonly inBrowser = isPlatformBrowser(inject(PLATFORM_ID));
}
