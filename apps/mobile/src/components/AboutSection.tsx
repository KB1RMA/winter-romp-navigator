import { aboutActions } from '@/actions/aboutActions';
import { build } from '@/hooks/build';
import { commitLabel, versionLabel } from '@/model/build';
import { ActionRow, InfoRow, Section } from './form';

/** Says which build this is, and opens the code it came from. */
const VersionRow = () => {
  const { version, number, commit } = build;
  const title = versionLabel(version, number);

  return commit ? (
    <ActionRow
      label={title}
      detail={commitLabel(commit)}
      onPress={() => aboutActions.openCommit(commit)}
    />
  ) : (
    <InfoRow title={title} detail={commitLabel(commit)} />
  );
};

/** Where to read the rules and reach whoever runs the app. */
export const AboutSection = () => (
  <Section
    title="About"
    footer="Aerial photos: USDA NAIP. Terrain: U.S. Geological Survey."
  >
    <ActionRow
      label="Privacy policy"
      onPress={() => aboutActions.openPage('privacy')}
    />
    <ActionRow
      label="Terms of use"
      onPress={() => aboutActions.openPage('terms')}
    />
    <ActionRow
      label="Contact support"
      onPress={() => aboutActions.openPage('support')}
    />
    <VersionRow />
  </Section>
);
