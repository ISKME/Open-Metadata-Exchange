import { mountOme } from '@/app';

const container = document.getElementById('root');
if (!container) throw new Error('index.html has no element with the id root');

// Dockerfile-fe sets data-base-path to /imls
mountOme(container, { basePath: container.dataset.basePath ?? '/', cmsUrl: container.dataset.cmsUrl });
