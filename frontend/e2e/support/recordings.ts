import type { TestInfo } from '@playwright/test';
import path from 'node:path';

const HAR_DIR = path.join(import.meta.dirname, '..', 'har');

export function desktopRecording(name: string): string {
  return path.join(HAR_DIR, 'desktop', `${name}.har`);
}

export function recordingOfTest(testInfo: TestInfo): string {
  const name = testInfo.titlePath.slice(1).join(' ').toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return path.join(HAR_DIR, testInfo.project.name, `${name}.har`);
}
