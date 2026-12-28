# Deploying the POC

The POC is hosted at https://musician-calls.vercel.app.

- Vercel project: https://vercel.com/davidimmanuelhartels-projects/musician-calls
- Supabase project: https://supabase.com/dashboard/project/etwqitrdbmnkumqyvntg (personal organization, Stockholm / eu-north-1).
- GitHub `main` is connected to Vercel for automatic deployment.
- Database migrations through `20261228233101_request_instrument.sql` are applied. Production credentials are configured in Vercel; local development continues using the separate Docker database.
- Hosted Auth callbacks are configured for the production origin. Custom SMTP is still required for sign-in emails to users outside the Supabase project team. The free default sender also rejects custom email templates, so hosted emails retain Supabase defaults until SMTP is configured. The callback supports both standard PKCE links and custom token-hash links.

The following steps document setup for another environment:

1. Create a separate Supabase project and apply `supabase/migrations` with the Supabase CLI. Use a dedicated project, never an existing application's database.
2. Configure the environment values listed in `.env.example`. `APP_URL` must be the canonical HTTPS origin. Set a strong random `RATE_LIMIT_SECRET`; keep it and the service-role key server-side.
3. Set the Supabase Auth site URL to the app origin and allow its `/auth/confirm` redirect URL. Copy `supabase/templates/magic-link.html` into both Magic Link and Confirm Signup email templates; it supports English and Danish. Configure SMTP for real authentication email delivery.
4. Deploy the Next.js app to a Node-compatible host, using Node 24, `npm ci`, and `npm run build`. The app uses server rendering and Server Actions; it is not a static export. PDFs upload directly to Supabase rather than through Next.js request bodies.
5. Verify the full workflow on the hosted origin, with an ensemble owner, an invited member, a nonmember and an anonymous musician browser. Confirm that auth redirects, PDF links and database policies work before inviting pilot participants.

## Operational details

- Apply `20260920000200_private_ensembles.sql` after the initial migration. It backfills existing calls into private ensembles without deleting calls, responses or attachments. Do not reset an existing database to upgrade.
- Ensemble owners manage saved details and access. Current members can create and manage calls. Private invitation URLs require verified sign-in and explicit joining; no invitation email service is used.

- Trust forwarded client IP headers only from the hosting proxy. On Vercel, the application reads `x-vercel-forwarded-for`; on another host, configure the proxy to overwrite `x-forwarded-for`. Do not forward arbitrary client-supplied values. The application hashes IPs and keeps rate-limit records for at most one hour during active use. These limits are basic POC abuse protection, not comprehensive anti-bot protection.
- Supabase's built-in Auth limits control magic-link requests. The application does not send response or selection emails.
- Configure periodic deletion through the Storage API for objects older than 24 hours in `call-pdfs` that are not referenced by `public.attachments`. Never delete storage metadata directly. Failed and abandoned browser uploads may otherwise accumulate. Completed-call retention should be agreed with the pilot organizers.
- Run `delete from public.response_rate_limits where created_at < now() - interval '1 hour'` periodically so the final rate-limit records are also removed when the app is idle.
- Calls and attachments are private. Downloads check membership or the personal invitation on every request. Older signed URLs issued before the privacy migration can remain valid for up to one hour; previously downloaded files cannot be recalled.
- No manual closing/reopening or call editing is included. The optional close endpoint was deferred because the agreed call status model has no cancelled state. Selection is the supported closure path.
- Draft recovery uses browser storage and therefore does not transfer across devices, browser profiles, or origins. Clearing site data removes the draft.
- The homepage contains no database-backed global call listing.

## Implementation references

The implementation follows the [Next.js Proxy convention](https://nextjs.org/docs/app/getting-started/proxy), [Supabase server-side client guidance](https://supabase.com/docs/guides/auth/server-side/creating-a-client?framework=nextjs), [email template documentation](https://supabase.com/docs/guides/auth/auth-email-templates), and [Storage access-control guidance](https://supabase.com/docs/guides/storage/security/access-control). Exact installed package versions are in `package-lock.json`; use the checked-in Node version.

## Google sign-in

1. In [Google Auth Platform](https://console.cloud.google.com/auth/clients), configure Tutti for an External audience with basic identity scopes. Create a Web application client with the authorized redirect URI `https://etwqitrdbmnkumqyvntg.supabase.co/auth/v1/callback` for production.
2. In [Supabase Auth providers](https://supabase.com/dashboard/project/etwqitrdbmnkumqyvntg/auth/providers), enable Google and save the client ID and secret. Keep the secret in Supabase. Allow the production app's `/auth/confirm` redirect with query parameters.
3. Refresh a private invite in a signed-out browser. The Google button appears when Supabase reports Google enabled. Sign in, verify the original invitation reopens, then join explicitly. Google sign-in works independently of SMTP. Email links remain available subject to the sender restrictions above.

## Direct requests

Direct requests default to the member’s ensemble instrument and part, falling back to the contact’s instrument when unset. Editing or clearing it changes the new request only. The numeric position is stored with the call and formatted in the recipient’s current language.

The ensemble opens on its private directory. The personal profile instrument remains a private sorting preference. Each ensemble membership can store a shared instrument and optional part number (1–99). The new roster uses the existing membership checks. Joining and editing write only the signed-in member’s part. Name and phone are account-wide. Preparing an invitation creates a dated request and personal link in one transaction. The member sends it in their messaging app. The Requests tab tracks replies and includes legacy calls. Access to a personal link allows a reply, so share it only with its intended recipient.

## Rehearsal dates

Owners can set regular weekdays and a shared local time range when creating the ensemble or from its header. The next three valid starts are calculated in Europe/Copenhagen. A date suggestion does not create an invitation. Choosing a sharing channel creates the private request. Email and SMS open drafts for the musician to send. If the device blocks the handoff, the same links remain available in the dialog.

## Reply notifications
Set server-only `RESEND_API_KEY` (sending permission) and `TUTTI_EMAIL_FROM` (e.g. `Tutti <replies@your-verified-domain.example>`) in Vercel Production and redeploy. Verify the sender domain in Resend first. The Resend test sender only delivers to the account owner. Set `APP_URL` to the canonical app origin. This is separate from Supabase sign-in email.

Direct email requests use the saved substitute address and include a private response link. The editable note travels with the email and is not stored in the calls table. If delivery cannot be confirmed, the requester can use the manual draft with the same note and link. The database blocks repeat email requests by the same member to the same player in the same ensemble for the same start time within five minutes and limits email requests to 30 direct requests per member per hour.

A saved reply or correction schedules an email in the language of the reply page to the original requester's current confirmed account email, provided they are still a member. The link opens the authenticated request. No guest token is included. Missing configuration disables delivery. Check Vercel logs for reply notification errors and Resend for delivery status. Transient errors are retried twice with one idempotency key. There is no persistent queue or backfill.

## Selection confirmations
On successful selection, Tutti emails the selected player's saved address if it still matches the directory. Resend acceptance is recorded in responses.confirmation_sent_at. This does not track delivery or opens. For the resend.dev test sender, set TUTTI_TEST_RECIPIENT to the account owner's email. Other addresses get a manual draft on the dashboard. For general delivery configure TUTTI_EMAIL_FROM on a verified domain and redeploy. The test recipient setting is ignored for verified senders.

## Tutti subdomain

The Vercel project accepts `tutti.davidhartel.com` alongside `musician-calls.vercel.app`. Both callback URLs are allowed in Supabase. Sign-in must finish on the host that started the session. Keep the existing APP_URL until DNS, HTTPS and sign-in on the custom origin have been checked. The production email sender changes separately after Resend verification. Namecheap manages the parent DNS zone. Use Vercel's project-specific CNAME for `tutti` and Resend's sending records on their separate child hosts. Preserve the parent domain's existing mail settings.
