import { createFileRoute, getRouteApi } from '@tanstack/react-router';
import { Article } from '@romp/ui';
import { Contact } from '../components/Contact';
import { seo } from '../seo';

const root = getRouteApi('__root__');

const Support = () => {
  const { account } = root.useLoaderData().links;

  return (
    <Article title="Support">
      <h2>Contact us</h2>
      <Contact />
      <p>
        For something offensive, open a trail report and choose “Flag this
        report” or “Block whoever posted this”. For a group’s name, on the Group
        tab choose “Groups on the map”, then “Report and hide”.
      </p>

      <h2>Delete your data</h2>
      <ul>
        <li>
          <strong>Your account:</strong> tap the person at the top right of any
          tab, then “Delete account”. This also leaves your group and deletes
          the reports made on that device. Without the app, use the{' '}
          <a href={account}>account page</a>.
        </li>
        <li>
          <strong>Your position:</strong> turn off location sharing.
        </li>
        <li>
          <strong>Your name and truck in a group:</strong> on the Group tab,
          choose “Leave group”.
        </li>
        <li>
          <strong>A trail report and its photo:</strong> open your report and
          choose “Delete this report”.
        </li>
        <li>
          <strong>A recorded track:</strong> on the Scout tab, open it and
          choose “Delete track”.
        </li>
        <li>
          <strong>Everything on your device:</strong> delete the app. iPhones
          and iPads keep an app’s saved keys after it is deleted, so if you
          signed in, sign out first. The random key sent with your reports
          stays, and holds nothing about you. This does not delete what is
          already on the server, so leave your group and delete your reports
          first.
        </li>
        <li>
          Anything left on the server is removed on the schedule in the{' '}
          <a href="/privacy">privacy policy</a>. To have something removed
          sooner, contact us and say what it is, such as the group’s name or the
          report’s place and time.
        </li>
      </ul>

      <h2>Credits</h2>
      <p>
        Aerial photos: USDA National Agriculture Imagery Program (NAIP).
        Terrain: U.S. Geological Survey (USGS).
      </p>
    </Article>
  );
};

export const Route = createFileRoute('/support')({
  head: () =>
    seo({
      path: '/support',
      title: 'Support',
      description:
        'Get help with No Whining, the companion app for the Winter Romp, report something offensive, or delete your account and data.',
    }),
  component: Support,
});
