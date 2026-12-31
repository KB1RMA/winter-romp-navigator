import type { Announcement } from '@romp/shared';
import { createFileRoute } from '@tanstack/react-router';
import { reportAge } from '@/model/reports';
import { call } from '../api';
import { useNow, useResource } from '../useResource';
import { Card, Cards, Muted, Panel, Problem, Waiting } from '../components/ui';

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
          <Cards>
            {data.map((news) => (
              <Card key={news.id}>
                <h3>{news.title}</h3>
                <p>{news.body}</p>
                <Muted>{reportAge(news.createdAt, now)}</Muted>
              </Card>
            ))}
          </Cards>
        </>
      )}
    </Panel>
  );
};

export const Route = createFileRoute('/news')({ component: News });
