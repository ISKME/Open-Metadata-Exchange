import { TabLinks } from '@/shared/ui';
import { type TabKey, tabs } from './navigation';

export function TabNav({ active, pathname }: { active: TabKey | null; pathname: string }) {
  return <TabLinks label="Main" links={tabs} active={active} currentPath={pathname} menuBelow="md" />;
}
