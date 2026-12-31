/** What a view shows while it has nothing else to: waiting, or what went wrong. */
import { ApiError, messageOf } from '../../api';
import { Button, ButtonAnchor } from './Button';
import { Stack } from './Layout';
import { Muted, Warning } from './Text';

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
    <Stack role="alert">
      <p>{signIn ? 'Sign in to use this.' : messageOf(error)}</p>
      {signIn ? (
        <ButtonAnchor href="/account">Sign in</ButtonAnchor>
      ) : (
        <Button onClick={onRetry}>Try again</Button>
      )}
    </Stack>
  );
};

export const Failure = ({ message }: { message: string | null }) =>
  message ? <Warning role="alert">{message}</Warning> : null;

export const Waiting = () => <Muted role="status">Loading…</Muted>;
