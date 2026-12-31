import type { ReactNode } from 'react';

type Props = { title: string; children: ReactNode };

/** A page that is mostly words or a form: policies, support and the account pages. */
export const Article = ({ title, children }: Props) => (
  <main className="article">
    <h1>{title}</h1>
    {children}
  </main>
);
