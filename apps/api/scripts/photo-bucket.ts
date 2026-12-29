export type Result = { ok: boolean; output: string };

/** What to do when the bucket is missing and cannot be created. */
export const bucketHelp = (bucket: string, purpose = 'report photos') =>
  [
    `The bucket "${bucket}" for ${purpose} could not be found or created, so nothing was deployed.`,
    'Check that:',
    '1. R2 is turned on in the Cloudflare dashboard. It asks for a payment method even for the free amount.',
    '2. The API token has "Workers R2 Storage: Edit" for this account.',
    `Then run this again, or create it from apps/api with: npx wrangler r2 bucket create ${bucket}`,
    `To deploy without ${purpose}, remove that bucket from this Worker in wrangler.jsonc.`,
  ].join('\n');

/** Safe to repeat: a bucket that exists is left alone, along with what is in it. */
export const ensureBucket = (
  bucket: string,
  wrangler: (...args: string[]) => Result,
  purpose?: string,
): 'exists' | 'created' => {
  if (wrangler('r2', 'bucket', 'info', bucket).ok) return 'exists';
  const created = wrangler('r2', 'bucket', 'create', bucket);
  if (!created.ok)
    throw new Error(
      `${created.output.trim()}\n\n${bucketHelp(bucket, purpose)}`,
    );

  return 'created';
};
