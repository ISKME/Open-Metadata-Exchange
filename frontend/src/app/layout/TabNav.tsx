import { TabLinks } from '@/shared/ui';
import { type TabKey, tabs } from './navigation';

export function TabNav({ active }: { active: TabKey | null }) {
  return <TabLinks label="Main" links={tabs} active={active} />;
}
