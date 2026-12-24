import { aboutActions } from '@/actions/aboutActions';
import { ActionRow, Section } from './form';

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
  </Section>
);
