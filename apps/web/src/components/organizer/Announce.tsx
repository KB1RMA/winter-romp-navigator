import { zodResolver } from '@hookform/resolvers/zod';
import { type Announcement, AnnouncementForm } from '@romp/shared';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { reportAge } from '@/model/reports';
import { call } from '../../api';
import { useAction, useNow, useResource } from '../../useResource';
import { TextAreaField, TextField } from '../fields';
import { ConfirmButton, Failure, Problem, Waiting } from '../ui';

const PATH = '/organizer/announcements';

const useAnnouncement = (defaultValues: { title: string; body: string }) =>
  useForm({ resolver: zodResolver(AnnouncementForm), defaultValues });

const Fields = ({
  form: { register, formState },
}: {
  form: ReturnType<typeof useAnnouncement>;
}) => {
  const { errors } = formState;

  return (
    <>
      <TextField
        label="Title"
        error={errors.title?.message}
        maxLength={80}
        required
        {...register('title')}
      />
      <TextAreaField
        label="Message"
        error={errors.body?.message}
        maxLength={500}
        {...register('body')}
      />
    </>
  );
};

const Send = ({ onSent }: { onSent: () => void }) => {
  const { busy, problem, run } = useAction();
  const form = useAnnouncement({ title: '', body: '' });
  /** What was checked, and waits for a second press. */
  const [draft, setDraft] = useState<{ title: string; body: string } | null>(
    null,
  );
  const ask = form.handleSubmit(setDraft);

  return (
    <form
      className="stack card"
      noValidate
      onSubmit={(event) => {
        void ask(event);
      }}
      onChange={() => {
        setDraft(null);
      }}
    >
      <h2>Send an announcement</h2>
      <Fields form={form} />
      {draft ? (
        <button
          type="button"
          className="danger"
          disabled={busy}
          onClick={() => {
            run(async () => {
              await call('POST', PATH, { body: draft });
              setDraft(null);
              form.reset();
              onSent();
            });
          }}
        >{`Yes, send “${draft.title}” to everyone`}</button>
      ) : (
        <button type="submit">Send to everyone</button>
      )}
      <Failure message={problem} />
    </form>
  );
};

const Edit = ({
  news: { title, body },
  path,
  onDone,
  onChange,
}: {
  news: Announcement;
  path: string;
  onDone: () => void;
  onChange: () => void;
}) => {
  const { busy, problem, run } = useAction();
  const form = useAnnouncement({ title, body });

  const save = form.handleSubmit((changed) => {
    run(async () => {
      await call('PUT', path, { body: changed });
      onDone();
      onChange();
    });
  });

  return (
    <form
      className="stack"
      noValidate
      onSubmit={(event) => {
        void save(event);
      }}
    >
      <Fields form={form} />
      <button type="submit" disabled={busy}>
        Save
      </button>
      <button type="button" onClick={onDone}>
        Cancel
      </button>
      <Failure message={problem} />
    </form>
  );
};

const Item = ({
  news,
  now,
  onChange,
}: {
  news: Announcement;
  now: number;
  onChange: () => void;
}) => {
  const { busy, problem, run } = useAction();
  const [editing, setEditing] = useState(false);
  const path = `${PATH}/${String(news.id)}`;

  return (
    <li className="card">
      {editing ? (
        <Edit
          news={news}
          path={path}
          onDone={() => {
            setEditing(false);
          }}
          onChange={onChange}
        />
      ) : (
        <>
          <h3>{news.title}</h3>
          <p>{news.body}</p>
          <p className="muted">{reportAge(news.createdAt, now)}</p>
          <div className="row">
            <button
              type="button"
              onClick={() => {
                setEditing(true);
              }}
            >
              Edit
            </button>
            <ConfirmButton
              label="Delete"
              disabled={busy}
              onConfirm={() => {
                run(() => call('DELETE', path).then(onChange));
              }}
            />
          </div>
        </>
      )}
      <Failure message={problem} />
    </li>
  );
};

export const Announce = () => {
  const now = useNow();
  const { data, error, reload } = useResource('admin-news', () =>
    call<Announcement[]>('GET', PATH),
  );
  if (!data)
    return error ? <Problem error={error} onRetry={reload} /> : <Waiting />;

  return (
    <>
      <Send onSent={reload} />
      <p className="muted">
        Editing or deleting changes the list in the app. It cannot take back a
        notification that already arrived.
      </p>
      <ul className="cards">
        {data.map((news) => (
          <Item key={news.id} news={news} now={now} onChange={reload} />
        ))}
      </ul>
    </>
  );
};
