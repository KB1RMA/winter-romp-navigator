import { createFileRoute } from '@tanstack/react-router';
import { Article } from '@romp/ui';
import { Contact } from '../components/Contact';
import { seo } from '../seo';

const Terms = () => {
  return (
    <Article title="Terms of use">
      <p>
        Updated December 28, 2026. By using No Whining you agree to these terms.
      </p>

      <h2>What you may not post</h2>
      <p>
        This covers group names and tags, member names, truck descriptions, spot
        names, report notes and photos. Slurs and strong profanity are refused
        automatically. Do not post anything abusive, hateful, threatening or
        sexual, anything illegal, or anything about other people without their
        consent. There is no tolerance for objectionable content or abusive
        users.
      </p>

      <h2>Reporting and removal</h2>
      <p>
        You can flag a trail report, block whoever posted it, or report a
        group’s name to hide the group. A group’s leader can remove members.
        Organizers review what is reported within 24 hours during the event.
        Content that breaks these terms is removed.
      </p>

      <h2>The map and reports may be wrong</h2>
      <p>
        The map, trail directions, positions and reports can be wrong, old or
        missing. A report is one person’s opinion and never means a trail is
        open or safe. Obey posted signs, the law and the event organizers, and
        use your own judgment. You drive at your own risk.
      </p>

      <h2>Do not use the screen while driving</h2>
      <p>
        Set things up before you move. While you are driving, leave the screen
        alone or have a passenger use it.
      </p>

      <h2>Sharing your location</h2>
      <p>
        Only share a group code, or let someone in, if you want them to see
        where your group is.
      </p>

      <h2>No warranty</h2>
      <p>
        The app is provided as it is, without any warranty, and may stop working
        or change at any time. It is not an emergency service and cannot call
        for help. As far as the law allows, we are not liable for loss or damage
        from using it.
      </p>

      <h2>Contact</h2>
      <Contact />
    </Article>
  );
};

export const Route = createFileRoute('/terms')({
  head: () =>
    seo({
      path: '/terms',
      title: 'Terms of use',
      description:
        'The rules for using No Whining, the companion app for the Winter Romp: what you may post, reporting, and driving safely.',
    }),
  component: Terms,
});
