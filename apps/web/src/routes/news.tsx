import type { Announcement } from '@romp/shared';
import { createFileRoute } from '@tanstack/react-router';
import { reportAge } from '@/model/reports';
import { call } from '../api';
import { Panel, Problem, Waiting } from '../components/ui';
import { useNow, useResource } from '../useResource';

const News = () => {
  const now = useNow();
  const { data, error, reload } = useResource(
    'news',
    () => call<Announcement[]>('GET', '/announcements'),
    15_000,
  );

  return (
    <Panel title="News">
      {!data ? (
        error ? (
          <Problem error={error} onRetry={reload} />
        ) : (
          <Waiting />
        )
      ) : (
        <>
          {data.length === 0 ? <p>No news yet.</p> : null}
          <ul className="cards">
            {data.map((news) => (
              <li key={news.id} className="card">
                <h3>{news.title}</h3>
                <p>{news.body}</p>
                <p className="muted">{reportAge(news.createdAt, now)}</p>
              </li>
            ))}
          </ul>
        </>
      )}
    </Panel>
  );
};

export const Route = createFileRoute('/news')({ component: News });
