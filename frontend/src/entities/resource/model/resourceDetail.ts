import type { Schemas } from '@/api';
import { webAddressOf, type WebAddress } from '@/shared/lib';

export interface Licence {
  name: string;
  url: WebAddress | null;
}

export interface ResourceDetail {
  id: number;
  channel: string;
  title: string;
  abstract: string;
  authors: string[];
  subjects: string[];
  levels: string[];
  languages: string[];
  materialTypes: string[];
  published: string | null;
  updated: string | null;
  licence: Licence | null;
  sourceUrl: WebAddress | null;
  history: string[];
  channelLogo: WebAddress | null;
  savedUrl: WebAddress | null;
}

const CC_LICENCE = /^CC-(BY(?:-NC)?(?:-ND|-SA)?)-(\d\.\d)$/i;
const CC_ZERO = /^CC0-(\d\.\d)$/i;

// The node numbers the cards of a channel and answers any other id with a 422, not a 404, so
// the page checks the id itself to show "not found"
export function isResourceId(id: string): boolean {
  return /^\d+$/.test(id);
}

export function licenceOf(spdx: string): Licence | null {
  const id = spdx.trim();
  if (!id) return null;
  const cc = CC_LICENCE.exec(id);
  if (cc?.[1] && cc[2]) {
    const terms = cc[1].toUpperCase();
    return {
      name: `CC ${terms} ${cc[2]}`,
      url: webAddressOf(`https://creativecommons.org/licenses/${terms.toLowerCase()}/${cc[2]}/`),
    };
  }
  const zero = CC_ZERO.exec(id);
  if (zero?.[1]) {
    return { name: `CC0 ${zero[1]}`, url: webAddressOf(`https://creativecommons.org/publicdomain/zero/${zero[1]}/`) };
  }
  return { name: id, url: null };
}

// A card from another node can carry any text as a date, and formatting it would throw
export function dateOf(raw: string | null | undefined): string | null {
  if (!raw || Number.isNaN(Date.parse(raw))) return null;
  return raw;
}

export function resourceDetailOf({ resource }: Schemas['ResourcePageResponse']): ResourceDetail {
  return {
    id: resource.id,
    channel: resource.channel,
    title: resource.title,
    abstract: resource.abstract,
    authors: resource.authors,
    subjects: resource.generalSubjects,
    levels: resource.levels,
    languages: resource.languages,
    materialTypes: resource.materialTypes,
    published: dateOf(resource.createDate),
    updated: dateOf(resource.updateDate),
    licence: licenceOf(resource.license_title),
    sourceUrl: webAddressOf(resource.micrositeResourceURL),
    history: resource.history,
    channelLogo: webAddressOf(resource.thumbnail),
    savedUrl: webAddressOf(resource.savedUrl),
  };
}
