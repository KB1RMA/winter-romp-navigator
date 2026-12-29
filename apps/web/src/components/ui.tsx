/** Pieces the views share. */
import { Link } from '@tanstack/react-router';
import { type ReactNode, useState } from 'react';
import { ApiError, messageOf } from '../api';
import { saveEventCode } from '../stored';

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

export const EventCodeForm = ({
  problem,
  onSaved,
}: {
  problem?: string;
  onSaved: () => void;
}) => (
  <form
    className="stack"
    onSubmit={(event) => {
      event.preventDefault();
      const code = new FormData(event.currentTarget).get('code');
      saveEventCode(typeof code === 'string' ? code.trim() : '');
      onSaved();
    }}
  >
    {problem ? <p role="alert">{problem}</p> : null}
    <label>
      Event code, from the organizers
      <input name="code" autoCapitalize="none" autoCorrect="off" required />
    </label>
    <button type="submit">Save</button>
  </form>
);

/** What stands between someone and a view: a sign-in, the event code, or a failure. */
export const Problem = ({
  error,
  onRetry,
}: {
  error: unknown;
  onRetry: () => void;
}) => {
  const status = error instanceof ApiError ? error.status : null;
  if (status === 401 && messageOf(error) === 'Wrong event code')
    return <EventCodeForm problem="Wrong event code" onSaved={onRetry} />;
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
