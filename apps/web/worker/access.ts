import { jwtVerify, type JWTVerifyGetKey } from 'jose';

/** Which Cloudflare Access application guards this Worker. */
export type AccessSettings = {
  /** `https://<team>.cloudflareaccess.com` */
  teamDomain: string;
  /** The application's audience tag. */
  audience: string;
};

/**
 * Whether Access signed this request in, for this application.
 *
 * Checked here as well as at the edge, so that turning Access off, or never turning it on, hides the map
 * instead of publishing it.
 */
export const signedIn = async (
  request: Request,
  { teamDomain, audience }: AccessSettings,
  keys: JWTVerifyGetKey,
) => {
  const token = request.headers.get('Cf-Access-Jwt-Assertion');
  if (!token) return false;

  try {
    await jwtVerify(token, keys, {
      issuer: teamDomain,
      audience,
      algorithms: ['RS256'],
    });

    return true;
  } catch {
    return false;
  }
};
