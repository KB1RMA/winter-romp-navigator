import { useState } from 'react';
import { Alert } from 'react-native';
import { SwitchRow } from './form';

/** Resolves to whether they still want to hide the group. */
const confirmHiding = () =>
  new Promise<boolean>((resolve) => {
    Alert.alert(
      'Hide your group?',
      "The Romp works best when everyone can see where the groups are. It's easier to meet up and to help each other out.\n\nPeople outside your group never see anyone's name, only the group's name, tag, number of trucks and center point, and whether that point is approximate.",
      [
        {
          text: 'Keep it visible',
          style: 'cancel',
          onPress: () => {
            resolve(false);
          },
        },
        {
          text: 'Hide group',
          style: 'destructive',
          onPress: () => {
            resolve(true);
          },
        },
      ],
    );
  });

/** Whether the whole event sees where the group is. Hiding it takes a second thought. */
export const VisibilitySwitch = ({
  published,
  disabled = false,
  onChange,
}: {
  published: boolean;
  disabled?: boolean;
  onChange: (published: boolean) => unknown;
}) => {
  // Shows the switch as off while asking, so that it moves back if they change their mind.
  const [hiding, setHiding] = useState(false);

  const change = async (next: boolean) => {
    if (next) {
      await onChange(true);

      return;
    }

    setHiding(true);

    try {
      if (await confirmHiding()) await onChange(false);
    } finally {
      setHiding(false);
    }
  };

  return (
    <SwitchRow
      label="Visible to all attendees"
      value={published && !hiding}
      disabled={disabled || hiding}
      onChange={change}
    />
  );
};
