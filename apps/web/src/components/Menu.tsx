import { Link } from '@tanstack/react-router';
import { useRef } from 'react';
import {
  commitLabel,
  commitUrl,
  versionLabel,
  type Commit,
} from '@/model/build';
import { waitingLabel } from '@/model/people';
import { SITE_URL } from '@romp/shared/site';
import { ORGANIZER_TOOLS } from '../organizerTools';
import { useAccount } from '../useAccount';
import { useWaiting } from '../waiting';
import { Icon } from './Icon';
import styles from './Menu.module.css';
import { Badge, Button, ButtonLink, Muted } from './ui';

// Set by vite.config.ts.
declare const __VERSION__: string;
declare const __COMMIT__: Commit | null;

/** Says which build this is, and links to the code it came from. */
const Version = () => {
  const commit = __COMMIT__;
  const label = (
    <span>
      {versionLabel(__VERSION__)}
      <Muted as="small">{commitLabel(commit)}</Muted>
    </span>
  );

  return commit ? (
    <a
      className={styles.version}
      href={commitUrl(commit)}
      target="_blank"
      rel="noreferrer"
    >
      {label}
    </a>
  ) : (
    <p className={styles.version}>{label}</p>
  );
};

const useTools = () => {
  const permissions = useAccount().data?.permissions ?? [];

  return ORGANIZER_TOOLS.filter(({ needs }) => permissions.includes(needs));
};

/** The organizer's pages that this account's role permits. */
const OrganizerLinks = ({ onFollow }: { onFollow?: () => void }) => {
  const { count } = useWaiting();

  return useTools().map(({ to, label, icon }) => (
    <Link key={to} to={to} onClick={onFollow}>
      <Icon name={icon} />
      {label}
      {to === '/organizer/requests' && count > 0 ? (
        <Badge count={count} className={styles.count} />
      ) : null}
    </Link>
  ));
};

/** The same links as a page, for `/organizer` itself. */
export const OrganizerIndex = () => (
  <nav
    className={`${styles.links} ${styles.page}`}
    aria-label="Organizer tools"
  >
    <OrganizerLinks />
  </nav>
);

/**
 * The menu at the top left of every view, as in the app. The browser's own popover opens it, closes
 * it on Escape or a press outside, and gives the focus back.
 */
export const Menu = () => {
  const { count } = useWaiting();
  const organizes = useTools().length > 0;
  const menuRef = useRef<HTMLElement>(null);

  // Following a link to a view leaves the page in place, and the menu with it.
  const close = () => {
    menuRef.current?.hidePopover();
  };

  return (
    <>
      <Button
        look="round"
        className={styles.button}
        popoverTarget="menu"
        aria-label={count > 0 ? `Menu, ${waitingLabel(count)}` : 'Menu'}
      >
        <Icon name="menu" />
        {count > 0 ? <Badge count={count} className={styles.count} /> : null}
      </Button>
      <nav
        ref={menuRef}
        id="menu"
        popover="auto"
        className={`${styles.menu} ${styles.links}`}
        aria-label="Menu"
      >
        <Link to="/reports" onClick={close}>
          <Icon name="report" />
          Trail conditions
        </Link>
        {organizes ? (
          <>
            <h2>Organizers</h2>
            <OrganizerLinks onFollow={close} />
          </>
        ) : null}
        <h2>About</h2>
        <a href={SITE_URL}>No Whining website</a>
        <a href={`${SITE_URL}/privacy`}>Privacy policy</a>
        <a href={`${SITE_URL}/terms`}>Terms of use</a>
        <a href={`${SITE_URL}/support`}>Contact support</a>
        <Version />
      </nav>
    </>
  );
};

/** At the top right of every view. */
export const AccountButton = () => (
  <ButtonLink to="/me" look="round" aria-label="Account">
    <Icon name="person" />
  </ButtonLink>
);
