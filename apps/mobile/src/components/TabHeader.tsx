import AboutIcon from '@expo/material-symbols/info.xml';
import AnnounceIcon from '@expo/material-symbols/campaign.xml';
import FlagIcon from '@expo/material-symbols/flag.xml';
import MenuIcon from '@expo/material-symbols/menu.xml';
import PeopleIcon from '@expo/material-symbols/group.xml';
import RequestsIcon from '@expo/material-symbols/person_add.xml';
import SettingsIcon from '@expo/material-symbols/settings.xml';
import SimulationIcon from '@expo/material-symbols/science.xml';
import TrucksIcon from '@expo/material-symbols/local_shipping.xml';
import { router, Stack } from 'expo-router';
import { Platform } from 'react-native';
import { aboutActions } from '@/actions/aboutActions';
import { AccountButton } from '@/components/HeaderButtons';
import { colors, showError } from '@/components/ui';
import { useLive } from '@/hooks/liveContext';
import { useWaitingCount } from '@/hooks/useAccessRequests';
import { useAppState } from '@/hooks/useAppState';
import { useOrganizer } from '@/hooks/useOrganizer';
import { waitingLabel } from '@/model/people';

const ios = process.env.EXPO_OS === 'ios';

/** Before iOS 26 a header button cannot have a badge, so the menu's icon changes instead. */
const showsBadge = !ios || Number.parseInt(String(Platform.Version), 10) >= 26;

const openPage = (page: 'privacy' | 'terms' | 'support') => () => {
  aboutActions.openPage(page).catch(showError);
};

type Props = {
  /** Over a map, where Android's buttons need something behind them. */
  overMap?: boolean;
};

/**
 * What each tab has at its top corners: the system's own menu at the left, and the account at the right.
 * The router reads the menu's items without rendering them, so they cannot be moved into components.
 */
export const TabHeader = ({ overMap = false }: Props) => {
  const { can } = useOrganizer();
  const { simulating } = useLive();
  const { demoMode } = useAppState();
  const waiting = useWaitingCount();
  // Android's menu is otherwise as see-through as the map's header.
  const container = overMap
    ? { buttonContainerColor: colors.card, backgroundColor: colors.card }
    : {};

  return (
    <>
      <Stack.Toolbar placement="left" {...container}>
        <Stack.Toolbar.Menu
          icon={
            !ios
              ? MenuIcon
              : waiting > 0 && !showsBadge
                ? 'line.3.horizontal.circle.fill'
                : 'line.3.horizontal'
          }
          accessibilityLabel={
            waiting > 0 ? `Menu, ${waitingLabel(waiting)}` : 'Menu'
          }
        >
          {waiting > 0 ? (
            <Stack.Toolbar.Badge>{String(waiting)}</Stack.Toolbar.Badge>
          ) : null}
          <Stack.Toolbar.MenuAction
            icon={ios ? 'gearshape' : SettingsIcon}
            onPress={() => {
              router.push('/map-settings');
            }}
          >
            Map settings
          </Stack.Toolbar.MenuAction>
          <Stack.Toolbar.Menu inline title="Organizers">
            <Stack.Toolbar.MenuAction
              hidden={!can('people')}
              icon={ios ? 'person.badge.plus' : RequestsIcon}
              onPress={() => {
                router.push('/organizer/requests');
              }}
            >
              {waiting > 0
                ? `Requests to join (${String(waiting)})`
                : 'Requests to join'}
            </Stack.Toolbar.MenuAction>
            <Stack.Toolbar.MenuAction
              hidden={!can('people')}
              icon={ios ? 'person.2' : PeopleIcon}
              onPress={() => {
                router.push('/organizer/people');
              }}
            >
              People
            </Stack.Toolbar.MenuAction>
            <Stack.Toolbar.MenuAction
              hidden={!can('moderate')}
              icon={ios ? 'flag' : FlagIcon}
              onPress={() => {
                router.push('/organizer/flagged');
              }}
            >
              Flagged content
            </Stack.Toolbar.MenuAction>
            <Stack.Toolbar.MenuAction
              hidden={!can('announce')}
              icon={ios ? 'megaphone' : AnnounceIcon}
              onPress={() => {
                router.push('/organizer/announce');
              }}
            >
              Announce
            </Stack.Toolbar.MenuAction>
            <Stack.Toolbar.MenuAction
              hidden={!can('moderate')}
              icon={ios ? 'truck.box' : TrucksIcon}
              onPress={() => {
                router.push('/organizer/trucks');
              }}
            >
              Trucks on the trails
            </Stack.Toolbar.MenuAction>
            <Stack.Toolbar.MenuAction
              // One that is running can always be stopped.
              hidden={!can('simulate') || !(demoMode || simulating)}
              icon={ios ? 'testtube.2' : SimulationIcon}
              onPress={() => {
                router.push('/organizer/simulation');
              }}
            >
              Simulation
            </Stack.Toolbar.MenuAction>
          </Stack.Toolbar.Menu>
          <Stack.Toolbar.Menu
            title="About"
            icon={ios ? 'info.circle' : AboutIcon}
          >
            <Stack.Toolbar.MenuAction onPress={openPage('privacy')}>
              Privacy policy
            </Stack.Toolbar.MenuAction>
            <Stack.Toolbar.MenuAction onPress={openPage('terms')}>
              Terms of use
            </Stack.Toolbar.MenuAction>
            <Stack.Toolbar.MenuAction onPress={openPage('support')}>
              Contact support
            </Stack.Toolbar.MenuAction>
          </Stack.Toolbar.Menu>
        </Stack.Toolbar.Menu>
      </Stack.Toolbar>
      <AccountButton {...container} />
    </>
  );
};
