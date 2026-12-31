import type { Links } from './links.ts';

/** The bar at the top of every page, on the website and on the API. */
export const Header = ({ site = '', account, map }: Links) => (
  <header className="bar">
    <nav className="wrap" aria-label="Main">
      <a className="brand" href={`${site}/`}>
        <img src={`${site}/icon.png`} alt="" width={32} height={32} />
        No Whining
      </a>
      {map ? <a href={map}>Web map</a> : null}
      <a href={`${site}/support`}>Support</a>
      <a href={account}>Account</a>
    </nav>
  </header>
);
