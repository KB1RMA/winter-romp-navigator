import type { Announcement } from '@romp/shared';
import { useState } from 'react';
import { reportAge } from '@/model/reports';
import { call } from '../../api';
import { useAction, useNow, useResource } from '../../useResource';
import { ConfirmButton, Failure, Problem, Waiting } from '../ui';

const PATH = '/organizer/announcements';

const fieldsOf = (form: HTMLFormElement) => {
  const data = new FormData(form);

  const text = (name: string) => {
    const value = data.get(name);

    return typeof value === 'string' ? value : '';
  };

  return { title: text('title'), body: text('body') };
};

const Fields = ({ title, body }: { title?: string; body?: string }) => (
  <>
    <label>
      Title
      <input name="title" defaultValue={title} maxLength={80} required />
    </label>
    <label>
      Message
      <textarea name="body" defaultValue={body} maxLength={500} rows={3} />
    </label>
  </>
);

const Send = ({ onSent }: { onSent: () => void }) => {
  const { busy, problem, run } = useAction();
  const [draft, setDraft] = useState<{ title: string; body: string } | null>(
    null,
  );
  const [sent, setSent] = useState(0);

  return (
    <form
      key={sent}
      className="stack card"
      onSubmit={(event) => {
        event.preventDefault();
        setDraft(fieldsOf(event.currentTarget));
      }}
      onChange={() => {
        setDraft(null);
      }}
    >
      <h2>Send an announcement</h2>
      <Fields />
      {draft ? (
        <button
          type="button"
          className="danger"
          disabled={busy}
          onClick={() => {
            run(async () => {
              await call('POST', PATH, { body: draft });
              setDraft(null);
              setSent((count) => count + 1);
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
        <form
          className="stack"
          onSubmit={(event) => {
            event.preventDefault();
            const body = fieldsOf(event.currentTarget);
            run(async () => {
              await call('PUT', path, { body });
              setEditing(false);
              onChange();
            });
          }}
        >
          <Fields title={news.title} body={news.body} />
          <button type="submit" disabled={busy}>
            Save
          </button>
          <button
            type="button"
            onClick={() => {
              setEditing(false);
            }}
          >
            Cancel
          </button>
        </form>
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
