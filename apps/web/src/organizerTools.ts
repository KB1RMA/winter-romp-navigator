import type { Permission } from '@romp/shared';
import type { IconName } from './components/Icon';

/** The organizer's pages, in the order of the app's menu, and the permission each needs. */
export const ORGANIZER_TOOLS = [
  {
    to: '/organizer/requests',
    label: 'Requests to join',
    icon: 'request',
    needs: 'people',
  },
  {
    to: '/organizer/people',
    label: 'People',
    icon: 'group',
    needs: 'people',
  },
  {
    to: '/organizer/registrations',
    label: 'Registrations',
    icon: 'list',
    needs: 'people',
  },
  { to: '/organizer/roles', label: 'Roles', icon: 'key', needs: 'roles' },
  {
    to: '/organizer/flagged',
    label: 'Flagged content',
    icon: 'flag',
    needs: 'moderate',
  },
  {
    to: '/organizer/announce',
    label: 'Announce',
    icon: 'news',
    needs: 'announce',
  },
  {
    to: '/organizer/trucks',
    label: 'Trucks on the trails',
    icon: 'truck',
    needs: 'moderate',
  },
] as const satisfies {
  to: string;
  label: string;
  icon: IconName;
  needs: Permission;
}[];
