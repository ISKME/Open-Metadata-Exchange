import type { Resource } from '@/entities/resource';

export type SaveTarget = Pick<Resource, 'channel' | 'id' | 'title' | 'savedUrl'>;
