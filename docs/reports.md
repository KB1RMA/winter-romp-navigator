# Trail reports

People say what an obstacle is like right now: easy, hard, need a winch, blocked, or clear now. A report can also have a note and a photo. **It is one person's opinion.** It never says that a trail is open or safe, and never hides or changes a one-way or "only when frozen" warning.

## Obstacles

An obstacle is a place on the bundled map, or a spot someone added.

- **The server has no map.** It knows a map place only by its id. The app adds the name and position, so the private map stays out of the database.
- Places to park, eat or sleep are left out by the words in their names (`model/obstacles.ts`), unless someone reports on one.
- Every named place on the map is a point of interest (`model/pointsOfInterest.ts`) with its own page, `/poi/<id>`, where even a parking area can be reported on. Its reports and photos are listed there and not as the trail's own conditions. Added spots are part of the trail.
- An added spot starts without a name, because nobody should type while driving. The app calls it "Spot on" and the trail. Whoever added it can name it later. If they don't, the next person who reports there can.
- To keep one place from becoming two, the app offers obstacles within 250 m and assumes one within 60 m. The server also joins added spots less than 20 m apart, for people who had no signal and could not see each other's.

## Age

Every report shows its age. It fades after 2 hours, and after 6 it turns gray and says "Old report". Tapping "Still like this" makes it count as recent again, but the time of the report itself never changes.

## Reporting while driving

`components/DriveReport.tsx` has the parts for the driving view:

| Part                | Does                                                                         |
| ------------------- | ---------------------------------------------------------------------------- |
| `ReportButton`      | Remembers the place and time at the first tap. Off while the position is old |
| `DriveReportPanel`  | The second tap picks the condition and saves. Photo and note wait for a stop |
| `ObstacleAheadCard` | The next reported obstacle on this trail, its distance and latest report     |

A practice drive must not show `ReportButton`: its position is made up.

## Without signal

Reports are saved on the device first (`storage/reportStore.ts`) and sent in order when there is signal, while the app is open. The app picks each report's id, so sending one twice changes nothing. Photos go after the reports. The latest list and up to 40 photos stay on the device for reading offline.

## API

All under `/v1`. "Attendee" is the same check as `GET /event/groups`.

| Request                            | From             | Does                                                             |
| ---------------------------------- | ---------------- | ---------------------------------------------------------------- |
| `GET /reports?version=`            | Attendee         | The latest reports, or 204 if nothing changed since `version`    |
| `PUT /reports/:id`                 | Attendee         | Adds a report. Sent again by its author, it changes the note     |
| `DELETE /reports/:id`              | Author           | Deletes it and its photo. Needs no event code or registration    |
| `PUT`, `GET /reports/:id/photo`    | Author, attendee | Stores or returns the photo                                      |
| `PUT /reports/:id/confirmation`    | Attendee         | "Still like this", counted once per device                       |
| `PUT /reports/:id/flag`            | Attendee         | Flags it                                                         |
| `PUT /reports/:id/block`           | Attendee         | Blocks whoever wrote it, and flags it                            |
| `GET /organizer/reports`           | Organizer        | Flagged reports, with what is hidden from others                 |
| `GET /organizer/reports/:id/photo` | Organizer        | A photo, hidden or not                                           |
| `POST /organizer/reports/:id/keep` | Organizer        | Clears the flags, and ignores new ones until the author edits it |
| `DELETE /organizer/reports/:id`    | Organizer        | Removes any report                                               |

A device that sends `X-Reporter` with `GET /reports` also gets `blocked`: the ids of reports by people it blocked, for the app to leave out.

The app asks once a minute. An answer of "nothing new" reads two rows, which keeps D1 within its free limits.

## Privacy and abuse

- Sending one takes a sign-in, but reports carry no names, groups or accounts. The app says who will see a report before the first one, because it shows that someone was at a place at a time.
- Each app makes up a random key and sends it (`X-Reporter`) when it writes, and each time it asks for reports. The server keeps only its hash, to know who may delete a report, and never gives it out. The hash does link one device's reports to each other in the database.
- **Language**: a short list of slurs and strong profanity (`packages/shared/src/language.ts`) is refused in notes and obstacle names, and in group and member names. It matches whole words only, so it is easy to get around. Flags and blocks are for the rest.
- **Blocking** (`PUT /reports/:id/block`) is kept as a pair of key hashes: who blocked, and whom. It cannot be undone, and goes once the blocked author has no reports left. It hides reports, not the name they gave an obstacle. Because the answer lists every report by that author, whoever blocks learns that those came from one device.
- One device can send 20 reports an hour. Making up another key gets around that, so each network is also limited to 60 changes a minute.
- **Flags**: whoever flags a report stops seeing its note and photo at once. Two flags hide them from everyone until an organizer looks. The condition stays visible, because it is one of five fixed words and may be a warning that others need.
- Reports, flags, photos and added spots are deleted 14 days after they arrive, by the daily job. An event is shorter than that, so nothing is left after it.

## Photos

Photos can show faces and plates, and the file can hold the exact place and time.

1. The device draws the picture again at 1280 pixels or less, which leaves its metadata behind. Then `cleanJpeg` in `packages/shared` rebuilds the file from only the parts needed to show it. The full-size copy from the camera is deleted.
2. The server runs `cleanJpeg` again on whatever arrives, and refuses anything that is not a JPEG, over 400 KB or over 1280 pixels.
3. They are in a private R2 bucket and served only by the Worker, with the attendee check.

All photos together stop at 1 GB, a tenth of what R2 gives for free.

### Setting up photos

`npm run dev` uses a local copy that needs no setup. Each hosted Worker has its own private bucket, named in `wrangler.jsonc`: `winter-romp-photos` for the real event and `winter-romp-photos-test` for the test backend.

1. Turn on R2 in the Cloudflare dashboard. It asks for a payment method even for the free amount.
2. If GitHub deploys, give its Cloudflare token "Workers R2 Storage: Edit" for the account.
3. Deploy as usual. `scripts/ensure-bucket.ts` runs first and creates the bucket if it is missing. If it can't, nothing is deployed and it says what to do.

Never turn on a bucket's public access or give it a domain. To check that it is off, from `apps/api`:

```bash
npx wrangler r2 bucket dev-url get winter-romp-photos-test
```

To run without photos, remove `r2_buckets` for that Worker from `wrangler.jsonc`. Everything else works, and the app hides the photo buttons.
