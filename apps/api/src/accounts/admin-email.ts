/**
 * The emails administrators get about one person: who it is, where to answer, and how to stop
 * getting them. Everything a person typed is escaped: it goes into someone else's mail.
 */
import { escape } from '../../../../packages/shared/src/page.ts';
import {
  PALETTE,
  RADIUS,
  TOUCH_TARGET,
} from '../../../../packages/shared/src/theme.ts';

export type AdminEmail = {
  title: string;
  intro: string;
  /** Label and value. Rows with no value are left out. */
  details: [string, string | null | undefined][];
  /** Opens the app on this screen where it is installed, and the website anywhere else. */
  link: { label: string; url: string };
  /** The switch under Account that turns this email off. */
  setting: string;
};

const why = (setting: string) =>
  `You get this email because you can approve people on No Whining. To stop it, open the app, tap the person at the top right, and under Notifications turn off ${setting}.`;

export const adminEmail = ({
  title,
  intro,
  details,
  link,
  setting,
}: AdminEmail) => {
  const known = details.filter((row): row is [string, string] =>
    Boolean(row[1]),
  );
  const { forest, onFill } = PALETTE;

  return {
    subject: title,
    text: [
      intro,
      known.map(([label, value]) => `${label}: ${value}`).join('\n'),
      `${link.label}:\n${link.url}`,
      `--\n${why(setting)}`,
    ].join('\n\n'),
    html: `<!doctype html>
<html lang="en"><body style="margin:0;padding:16px;font:16px/1.5 -apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif">
<div style="max-width:480px;margin:0 auto">
<h1 style="font-size:20px">${escape(title)}</h1>
<p>${escape(intro)}</p>
<table style="border-collapse:collapse">${known
      .map(
        ([label, value]) =>
          `<tr><th align="left" valign="top" style="padding:4px 16px 4px 0;white-space:nowrap">${escape(label)}</th><td style="padding:4px 0;overflow-wrap:anywhere">${escape(value)}</td></tr>`,
      )
      .join('')}</table>
<p><a href="${escape(link.url)}" style="display:block;line-height:${TOUCH_TARGET}px;text-align:center;text-decoration:none;font-weight:700;background:${forest.light};color:${onFill.light};border-radius:${RADIUS.button}px">${escape(link.label)}</a></p>
<hr>
<p style="font-size:13px">${escape(why(setting))}</p>
</div></body></html>`,
  };
};
