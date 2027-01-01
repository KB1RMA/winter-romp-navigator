import { createFileRoute, getRouteApi } from '@tanstack/react-router';
import { Article } from '@romp/ui';
import { Contact } from '../components/Contact';
import { seo } from '../seo';

const root = getRouteApi('__root__');

const Privacy = () => {
  const { account } = root.useLoaderData().links;

  return (
    <Article title="Privacy policy">
      <p>
        Updated January 1, 2027. No Whining is a companion app for the Winter
        Romp off-road event, with its trail map. It has no ads or tracking, we
        add no analytics of our own, and we do not sell your data. The app is
        only for registered Winter Romp attendees, so it asks you to sign in and
        be approved. The trail map is downloaded once you are approved.
      </p>

      <h2>What stays on your device</h2>
      <p>
        Once downloaded, the map is stored on your device and works with no
        signal. The tracks you record and any record of where you have driven
        stay on your device and are not sent to our server. A track leaves your
        device only if you export or share it yourself. Deleting the app deletes
        them. Your own device backups may include app data.
      </p>

      <h2>Your account</h2>
      <p>
        You need an account, and approval, so that the map, groups, news and
        reports are only for people at the event. You sign in with a code we
        email you, or with Apple, Google or Facebook, or with a passkey you add
        later.
      </p>
      <ul>
        <li>
          <strong>What we keep:</strong> your email address, the number that
          Apple, Google or Facebook knows you by if you use one, your first and
          last name if Apple or Google gives it, and when you last used the
          account. We do not keep your picture, or anything else from them. We
          do not ask Facebook for your address. If you add a passkey: the public
          half of its key, when you added it, and what kind it is, such as which
          password manager made it and whether it syncs. Your face and
          fingerprints stay on your phone, and we never receive them.
        </li>
        <li>
          <strong>Notification choices:</strong> which notifications you have
          turned off.
        </li>
        <li>
          <strong>What it is for:</strong> signing you in, and matching you to
          your registration for the event if the organizers share those with us.
          A registration is a name, email address, vehicle and party size.
        </li>
        <li>
          <strong>Your vehicle:</strong> the year, model and color you give are
          kept with your account, and shown to the members of your group, or of
          a group you ask to join. Administrators can look it up.
        </li>
        <li>
          <strong>Approval:</strong> administrators of the app see the email
          address of each account, the name from Apple or Google, what you send
          them when you ask to join (your name, how you are coming to the event
          and with whom, your vehicle, and what you write about yourself),
          whether you are approved or declined, and any role you have. Emails to
          administrators about a new account or a request to join carry these
          too.
        </li>
        <li>
          <strong>What it is not connected to:</strong> your groups, positions
          and trail reports do not record which account they came from.
        </li>
        <li>
          <strong>How long:</strong> until you delete the account, or 18 months
          after you last use it. Sign-in codes are deleted within about a day.
          Registrations, approvals and requests to join are deleted on July 1
          after the event.
        </li>
      </ul>
      <p>
        Delete your account at any time in the app, or on the{' '}
        <a href={account}>account page</a>. It takes effect right away. On the
        web, we use cookies only to sign you in and keep you signed in. The
        website also remembers, in your browser, the random key sent with your
        reports, which reports you wrote or flagged, and a group you joined
        there.
      </p>

      <h2>Location</h2>
      <p>
        The app uses your location to show where you are. It can keep using it
        in the background while you are sharing with your group or recording a
        track, so that this still works with the screen off. The map website
        uses it only while you have it show your location or its driving view is
        open, and neither sends nor saves it. Your location is sent to our
        server only when:
      </p>
      <ul>
        <li>
          <strong>You turn on sharing.</strong> The members of your group see
          your position, direction, speed and how old it is. Sharing is off
          until you turn it on, and turns itself off after 10 hours. Turning it
          off removes your position from the server. If that can’t be done right
          away, such as without a connection, it happens the next time the app
          is open and has one. A position older than 12 hours is cleared.
        </li>
        <li>
          <strong>You look for a group nearby, or ask to join one.</strong> Your
          position is used to check which groups are close, and is not saved.
        </li>
        <li>
          <strong>You let people nearby join your group.</strong> A position
          rounded to about 100 meters is kept for up to about 10 minutes.
        </li>
        <li>
          <strong>You report what a spot on a trail is like.</strong> The report
          holds the place and the time.
        </li>
      </ul>

      <h2>What we keep on the server, and for how long</h2>
      <ul>
        <li>
          <strong>Groups:</strong> the group’s name, tag and radio channel, and
          each member’s name, truck description and latest position. Leaving a
          group removes yours. A group is deleted about 5 days after it is
          started, or when its last member leaves.
        </li>
        <li>
          <strong>Requests to join a group:</strong> your name and truck, for
          about 5 minutes. They are erased sooner if the group declines.
        </li>
        <li>
          <strong>Trail reports:</strong> the condition, note, photo, place,
          time, any name you give a spot, and confirmations and flags. You can
          delete your own report at any time. Otherwise all of these are deleted
          14 days after they arrive.
        </li>
        <li>
          <strong>Blocks:</strong> who you blocked, recorded only as scrambled
          keys. A block is deleted once the blocked person has no reports left
          on the server.
        </li>
        <li>
          <strong>Reported group names:</strong> that your app reported a group,
          until the group is deleted or organizers decide to keep it.
        </li>
        <li>
          <strong>A random key</strong> made by your app, sent with reports,
          flags and blocks, and whenever the app asks for the latest trail
          reports, so that people you blocked can be left out. We keep only a
          scrambled form of it, to know what is yours and to limit abuse.
        </li>
        <li>
          <strong>Photos</strong> are resized and stripped of hidden details,
          such as where and when they were taken, before they are stored. What
          the picture itself shows, such as faces or license plates, remains.
        </li>
        <li>
          <strong>Notification token:</strong> if you turn on notifications, the
          address Apple or Google gives your device so announcements can reach
          it. It is kept until you delete your account, or Apple or Google tells
          us it no longer works.
        </li>
      </ul>

      <h2>Who can see it</h2>
      <ul>
        <li>
          Anyone who is in your group sees its members’ names, trucks and shared
          positions. People need the group code, or a member letting them in.
        </li>
        <li>
          If your group is published, everyone at the event can see its name,
          tag, number of trucks and center point, and whether that point is
          approximate, but not who is in it. While a member lets people nearby
          join, people close by can see its name and tag.
        </li>
        <li>
          Event organizers and the moderators they choose can see how many
          trucks in each group are sharing and on the trails, with the group’s
          name and tag, even if it is not published. They also review reported
          content.
        </li>
        <li>
          Trail reports and their photos are visible to people at the event.
          They carry no name or group, but they do show that someone was at that
          place at that time.
        </li>
      </ul>

      <h2>Companies that help run the app</h2>
      <p>
        Cloudflare runs our server and storage. Its request logs include details
        such as your IP address and are kept for up to 7 days. Copies of
        databases kept for recovery can hold deleted data for up to 30 days
        more. Resend, or Cloudflare, sends our emails, such as sign-in codes and
        notices to administrators, and sees the address they go to and what they
        say. Apple, Google or Facebook know that you use this app if you sign in
        with them. Apple, or Google on Android, delivers notifications. On
        Android, Google’s barcode scanner, which reads group QR codes, and its
        notification service send Google technical details, such as the device
        model, app version, an identifier for the installation and errors, for
        diagnostics and usage statistics. We use your IP address briefly to
        limit abuse.
      </p>

      <h2>Your choices</h2>
      <p>
        You can use the map without sharing your location. You can turn off
        location, camera and notifications in your device’s settings, and choose
        which notifications you get on the Account screen in the app. See{' '}
        <a href="/support">Support</a> for how to delete your data.
      </p>

      <h2>Contact</h2>
      <Contact />
    </Article>
  );
};

export const Route = createFileRoute('/privacy')({
  head: () =>
    seo({
      path: '/privacy',
      title: 'Privacy policy',
      description:
        'What the No Whining app for the Winter Romp keeps about you, who can see it, how long it is kept and how to delete it.',
    }),
  component: Privacy,
});
