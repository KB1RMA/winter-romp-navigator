import type { ComponentProps, ReactNode } from 'react';
import { Button, ButtonLink } from './Button';
import styles from './Panel.module.css';

/** The box alone. `data-panel` tells the map and the buttons over it to make room. */
export const PanelFrame = (
  props: Omit<ComponentProps<'section'>, 'className'>,
) => <section {...props} data-panel className={styles.panel} />;

/** A view over the map. */
export const Panel = ({
  title,
  onClose,
  children,
}: {
  title: string;
  /** Goes back to the map if left out. */
  onClose?: () => void;
  children: ReactNode;
}) => (
  <PanelFrame aria-label={title}>
    <div className={styles.heading}>
      <h2>{title}</h2>
      {onClose ? (
        <Button onClick={onClose}>Close</Button>
      ) : (
        <ButtonLink to="/">Close</ButtonLink>
      )}
    </div>
    {children}
  </PanelFrame>
);
