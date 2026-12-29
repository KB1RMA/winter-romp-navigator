/** Pieces the views share. */
import { Link } from '@tanstack/react-router';
import { type ReactNode, useState } from 'react';
import { ApiError, messageOf } from '../api';

/** A view over the map. */
export const Panel = ({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) => (
  <section className="panel" aria-label={title}>
    <div className="heading">
      <h2>{title}</h2>
      <Link to="/" role="button">
        Close
      </Link>
    </div>
    {children}
  </section>
);

/** What stands between someone and a view: a sign-in, approval, or a failure. */
export const Problem = ({
  error,
  onRetry,
}: {
  error: unknown;
  onRetry: () => void;
}) => {
  const signIn = error instanceof ApiError && error.reason === 'sign-in';

  return (
    <div className="stack" role="alert">
      <p>{signIn ? 'Sign in to use this.' : messageOf(error)}</p>
      {signIn ? (
        <a href="/account" role="button">
          Sign in
        </a>
      ) : (
        <button type="button" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
};

/** For what cannot be undone: the first press asks, the second does it. */
export const ConfirmButton = ({
  label,
  disabled = false,
  onConfirm,
}: {
  label: string;
  disabled?: boolean;
  onConfirm: () => void;
}) => {
  const [asking, setAsking] = useState(false);

  return asking ? (
    <>
      <button
        type="button"
        className="danger"
        disabled={disabled}
        onClick={() => {
          setAsking(false);
          onConfirm();
        }}
      >{`Yes, ${label.toLowerCase()}`}</button>
      <button
        type="button"
        onClick={() => {
          setAsking(false);
        }}
      >
        Cancel
      </button>
    </>
  ) : (
    <button
      type="button"
      disabled={disabled}
      onClick={() => {
        setAsking(true);
      }}
    >
      {label}
    </button>
  );
};

export const Failure = ({ message }: { message: string | null }) =>
  message ? (
    <p className="warning" role="alert">
      {message}
    </p>
  ) : null;

export const Waiting = () => (
  <p className="muted" role="status">
    Loading…
  </p>
);
