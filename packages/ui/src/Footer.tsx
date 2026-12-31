import { REPOSITORY_URL, SERVICES_VERSION } from '../../shared/src/site.ts';
import type { Links } from './links.ts';

const COMMIT = /^[0-9a-f]{7,40}$/;

/** Which build is running: the services' version, and its commit where known. */
const Build = ({ commit = '' }: Pick<Links, 'commit'>) => {
  const version = `Version ${SERVICES_VERSION}`;

  return COMMIT.test(commit) ? (
    <a
      href={`${REPOSITORY_URL}/commit/${commit}`}
    >{`${version} (${commit.slice(0, 7)})`}</a>
  ) : (
    version
  );
};

/** Rendered for each request, so the year is always the current one. */
export const Footer = ({ site = '', commit }: Links) => (
  <footer className="foot">
    <div className="wrap">
      <nav aria-label="About">
        <a href={`${site}/privacy`}>Privacy</a>
        <a href={`${site}/terms`}>Terms</a>
        <a href={`${site}/support`}>Support</a>
        <a href={REPOSITORY_URL}>GitHub</a>
      </nav>
      <p>
        {`© ${String(new Date().getUTCFullYear())} No Whining · `}
        <Build commit={commit} />
      </p>
    </div>
  </footer>
);
