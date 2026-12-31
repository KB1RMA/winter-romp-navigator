import { getRouteApi } from '@tanstack/react-router';

const root = getRouteApi('__root__');

export const Contact = () => {
  const { supportEmail } = root.useLoaderData();

  return supportEmail ? (
    <p>
      Email <a href={`mailto:${supportEmail}`}>{supportEmail}</a>.
    </p>
  ) : (
    <p>Ask the event organizers for help.</p>
  );
};
