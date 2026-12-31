import { createRootRoute } from '@tanstack/react-router';
import { AccountProvider } from '../AccountProvider';
import { Shell } from '../components/Shell';
import { WaitingProvider } from '../WaitingProvider';

export const Route = createRootRoute({
  component: () => (
    <AccountProvider>
      <WaitingProvider>
        <Shell />
      </WaitingProvider>
    </AccountProvider>
  ),
});
