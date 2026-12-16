import ExploreOutlined from '@mui/icons-material/ExploreOutlined';
import GroupOutlined from '@mui/icons-material/GroupOutlined';
import NotificationsNoneOutlined from '@mui/icons-material/NotificationsNoneOutlined';
import TuneOutlined from '@mui/icons-material/TuneOutlined';
import type { ReactNode } from 'react';
import { routes } from '@/shared/config/routes';

export interface LearnAboutTopic {
  title: string;
  text: string;
  icon: ReactNode;
  links: { label: string; to: string }[];
}

// Sub-paths of the legacy My Library routes in routeConfig.tsx: rename them together
export const learnAbout: LearnAboutTopic[] = [
  {
    title: 'Share',
    text: "Share your institution's OER with other libraries.",
    icon: <GroupOutlined />,
    links: [{ label: 'Manage shared OER', to: `${routes.myLibrary}/shared-collections` }],
  },
  {
    title: 'Explore and sync',
    text: 'Find OER and sync it to your own library.',
    icon: <ExploreOutlined />,
    links: [
      { label: 'Search for OER', to: routes.search },
      { label: 'Discover channels', to: routes.explore },
    ],
  },
  {
    title: 'Stay updated',
    text: 'Get notified when a channel you follow changes.',
    icon: <NotificationsNoneOutlined />,
    links: [{ label: 'Subscribed channels', to: `${routes.myLibrary}/subscribed-updates` }],
  },
  {
    title: 'Set preferences',
    text: 'Get content recommended from your preferences.',
    icon: <TuneOutlined />,
    links: [{ label: 'Preferences', to: `${routes.myLibrary}/subscribed-preferences` }],
  },
];
