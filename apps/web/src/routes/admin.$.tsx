import { createFileRoute, redirect } from '@tanstack/react-router';

const MOVED = {
  people: '/organizer/requests',
  users: '/organizer/people',
  reports: '/organizer/flagged',
  news: '/organizer/announce',
} as const;

const isMoved = (page: string): page is keyof typeof MOVED =>
  Object.hasOwn(MOVED, page);

/** Where the organizer tools were. The API's emails and account page still link here. */
export const Route = createFileRoute('/admin/$')({
  beforeLoad: ({ params: { _splat: page = '' } }) => {
    // eslint-disable-next-line @typescript-eslint/only-throw-error -- how the router redirects
    throw redirect({
      to: isMoved(page) ? MOVED[page] : '/organizer',
      replace: true,
    });
  },
});
