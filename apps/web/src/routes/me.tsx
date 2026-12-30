import {
  type Account,
  ATTENDING_LABELS,
  type Attending,
  LAND_ROVER_MODELS,
  REGISTERED_AS_LABELS,
  type VehicleKind,
} from '@romp/shared';
import { createFileRoute } from '@tanstack/react-router';
import { useState } from 'react';
import { needsVehicle } from '@/model/profile';
import { call } from '../api';
import { Failure, Panel, Problem, Waiting } from '../components/ui';
import { useAccount } from '../useAccount';
import { useAction } from '../useResource';

const Ask = ({ account, onSent }: { account: Account; onSent: () => void }) => {
  const { busy, problem, run } = useAction();
  const { request, vehicle } = account;
  const [attending, setAttending] = useState<Attending | ''>(
    request?.attending ?? '',
  );
  const [kind, setKind] = useState<VehicleKind>(vehicle?.kind ?? 'land-rover');
  if (request && request.status !== 'pending')
    return <p>{`Your request to join was ${request.status}.`}</p>;

  return (
    <form
      className="stack card"
      onSubmit={(event) => {
        event.preventDefault();
        const fields = new FormData(event.currentTarget);
        const body = {
          name: fields.get('name'),
          attending,
          registeredAs: fields.get('registeredAs'),
          vehicle: needsVehicle(attending)
            ? {
                kind,
                year: Number(fields.get('year')),
                model: fields.get('model'),
                color: fields.get('color'),
              }
            : null,
          message: fields.get('message'),
        };
        run(() =>
          call('PUT', '/account/access-request', { body }).then(onSent),
        );
      }}
    >
      <h3>{request ? 'Your request is waiting' : 'Ask for access'}</h3>
      <p className="muted">
        This is only for people registered for the Winter Romp. The organizers
        check each request against the registrations, and email you when you are
        approved.
      </p>
      <label>
        Your name
        <input
          name="name"
          defaultValue={request?.name}
          maxLength={80}
          required
        />
      </label>
      <label>
        At the Romp
        <select
          value={attending}
          required
          onChange={(event) => {
            setAttending(event.target.value as Attending | '');
          }}
        >
          <option value="">Choose</option>
          {Object.entries(ATTENDING_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      {attending ? (
        <label>
          {REGISTERED_AS_LABELS[attending]}
          <input
            name="registeredAs"
            defaultValue={request?.registeredAs}
            placeholder="First and last name"
            maxLength={80}
            required
          />
        </label>
      ) : null}
      {needsVehicle(attending) ? (
        <>
          <label>
            Your vehicle
            <select
              value={kind}
              onChange={(event) => {
                setKind(event.target.value as VehicleKind);
              }}
            >
              <option value="land-rover">Land Rover</option>
              <option value="hybrid">Hybrid or custom build</option>
              <option value="other-make">Not a Land Rover (sponsored)</option>
            </select>
          </label>
          <label>
            {kind === 'other-make' ? 'Make and model' : 'Model'}
            <input
              name="model"
              list={kind === 'land-rover' ? 'models' : undefined}
              defaultValue={vehicle?.model}
              maxLength={40}
              required
            />
          </label>
          <datalist id="models">
            {LAND_ROVER_MODELS.map((model) => (
              <option key={model} value={model} />
            ))}
          </datalist>
          <label>
            Year
            <input
              name="year"
              type="number"
              min={1945}
              max={2100}
              defaultValue={vehicle?.year}
              required
            />
          </label>
          <label>
            Color
            <input
              name="color"
              defaultValue={vehicle?.color}
              maxLength={30}
              required
            />
          </label>
        </>
      ) : null}
      <label>
        How would the organizers know you?
        <textarea
          name="message"
          placeholder="Where you're from, past Romps, your club"
          required
          defaultValue={request?.message}
          maxLength={300}
          rows={3}
        />
      </label>
      <button type="submit" disabled={busy}>
        {request ? 'Update' : 'Send'}
      </button>
      <Failure message={problem} />
    </form>
  );
};

const Me = () => {
  const { data: account, error, reload } = useAccount();

  return (
    <Panel title="Account">
      {account === undefined ? (
        error ? (
          <Problem error={error} onRetry={reload} />
        ) : (
          <Waiting />
        )
      ) : account === null ? (
        <a href="/account" role="button">
          Sign in
        </a>
      ) : (
        <>
          <p>{account.email ?? 'No email address'}</p>
          {account.registrations.map((registration) => (
            <p key={registration.id} className="muted">
              {`${String(registration.year)}: ${registration.name}, ${registration.vehicle}, party of ${String(registration.partySize)}`}
            </p>
          ))}
          {account.access.allowed ? null : (
            <>
              <p>Your account is waiting for the organizers&apos; approval.</p>
              <Ask account={account} onSent={reload} />
            </>
          )}
          <a href="/account" role="button">
            Sign out or delete account
          </a>
        </>
      )}
    </Panel>
  );
};

export const Route = createFileRoute('/me')({ component: Me });
