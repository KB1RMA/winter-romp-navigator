import { createRouter } from '@tanstack/react-router';
import { ViewFailed } from './components/Failed';
import { ButtonsSkeleton } from './components/Skeletons';
import { routeTree } from './routeTree.gen';
import { Notice } from './components/ui';

const Missing = () => (
  <Notice role="alert">There is nothing at this address.</Notice>
);

export const router = createRouter({
  routeTree,
  defaultErrorComponent: ViewFailed,
  defaultNotFoundComponent: Missing,
  defaultPendingComponent: ButtonsSkeleton,
  // A skeleton at once, not after a second of nothing.
  defaultPendingMs: 0,
  defaultPendingMinMs: 200,
  // Fetches a view's chunk as soon as someone reaches for its link.
  defaultPreload: 'intent',
});

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
