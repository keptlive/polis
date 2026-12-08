# This fork

This is [Polis](https://github.com/compdemocracy/polis) with the small
changes that [Community Forum](https://github.com/keptlive/community-forum)
needs. Community Forum is a public site for a town or neighborhood: people
vote on statements without an account, start topics, and get updates by
email or as a notification on their phone. Polis does the voting and the
statistics; a small hub (MIT-licensed, in the Community Forum repository)
does everything around it, and talks to Polis only over its HTTP API.

Everything here stays under Polis's license, the
[GNU Affero General Public License v3.0](LICENSE).

## Base

Branch `keptlive` starts from upstream commit
`40cccfd0` ("Fix stale group-k-smoother crash on large conversations
(#2536)", 2026-04-09), the head of `edge` when our deployment was unpacked
on 2026-04-21. How we know:

- Upstream commit `257dde88` (2026-02-17, "client participation beta")
  added `EmailSubscribeForm.tsx` and set `auth.ts`, `[conversation_id].astro`
  and `Layout.astro` to exactly the versions our deployment had edited
  (same blob hashes), so the base is no older than that.
- `docker-compose.yml` on our deployment is upstream's 2026-01-16 version
  plus three image names; upstream changed that file again on 2026-09-07,
  and `SurveyForm.tsx` and `[conversation_id].astro` in October. So the base
  is older than 2026-09-07.
- None of the edited files changed upstream between those dates, so the
  files alone cannot name one commit in that window. The date the copy was
  unpacked does: `40cccfd0` was the newest commit on `edge` (and on
  `stable`) on 2026-04-21; the next one was committed on 2026-04-26.

## What is different

One commit per change, on top of the base:

| Commit | Files | Why |
|---|---|---|
| Branding: Community Forum name and green theme | `client-admin` header, theme and webpack config, `client-admin/Dockerfile`, `file-server/Dockerfile`; `client-participation-alpha` header, layout, styles, Dockerfile, `env.d.ts`; `docker-compose.yml` and `example.env` (three build settings) | The site carries its own name, set at build time, and its own colors. No Polis logo or donation message in the conversation page footer. Fonts come from the site itself, never from a third party. |
| Statement form: feedback banner below the writing tips | `SurveyForm.tsx`, `global.css` | "Statement sent" was easy to miss on a phone. |
| Email subscribe box uses the community hub's notifications | `EmailSubscribeForm.tsx`, plus the `STORAGE_PREFIX` build setting (`env.d.ts`, Dockerfile, `docker-compose.yml`, `example.env`) | The deployment sends email and phone notifications from the hub, not through Polis's SES sender. The box keeps the account under `<STORAGE_PREFIX>-account`, which must match the forum's `storagePrefix`. |
| Server-side rendering behind a TLS proxy | `lib/net.ts` | Server-side calls from the participation client to the Polis server were redirected as insecure. |
| Admin sign-in: read the email from the OIDC userinfo endpoint | `server/src/auth/jwt-middleware.ts` | Some identity providers leave the email out of access tokens. The userinfo answer is used only when it is about the token's own subject (same `sub`). This commit also left an unverified email unset; the next row narrows that. |
| Admin sign-in: an unverified userinfo email can't start a new login | `server/src/auth/jwt-middleware.ts`, `server/src/auth/create-user.ts` | An email the identity provider hasn't verified could be someone else's address. A new login with one is refused before any account is touched (in `create-user.ts`, before the "No mapping exists" upsert), so it can't claim that person's Polis account. A login already linked to a Polis account keeps working whatever the provider says about the email, as on the live deployment. Tokens from Community Forum's own sign-in always carry a verified email. |
| Conversation pages under readable URLs | `lib/auth.ts`, `[conversation_id].astro` | The hub serves conversations at `/<slug>`; the page gets its ID from the server instead of the address. |
| Keep this device's participant token | `[conversation_id].astro` | A server-minted token could hide the votes a device had already cast. |
| Review and change your votes; see results | `[conversation_id].astro` | Two small panels under the statement form. Results come from the hub's `/public/results`. |
| Link to the source (AGPL-3.0 section 13) | `[conversation_id].astro`, plus the `SOURCE_URL` build setting | Users of the modified program over a network are offered its source: a "Source" link in the conversation page footer, by default to https://github.com/keptlive/polis/tree/keptlive. |
| No third-party analytics by default | `client-admin/public/index.html`, `client-participation/public/index.ejs`, `client-report/public/index.html` | Upstream loads Simple Analytics on the admin console, the older participation client and the report page; the forum promises no third-party trackers. The admin console also stops loading Space Mono from Google Fonts. Google Analytics in the older client stays opt-in (only with `GA_TRACKING_ID` set at build time). |

Three of these need the Community Forum hub on the same origin
(`/public/account`, `/public/subscribe`, `/public/topics`,
`/public/results`). Without the hub, the subscribe box and the results
panel show an error and the address is not shortened; voting works as in
upstream.

## Building

Set the site's build settings in `.env` at the top of the checkout
(docker compose reads it):

```sh
BRAND_LEAD=Riverton             # optional first word, shown plain
BRAND_NAME=Community Forum      # shown in italics
BRAND_SHORT=Riverton Forum      # admin console header (file-server image build)
STORAGE_PREFIX=riverton         # must equal the forum's storagePrefix (default "forum")
SOURCE_URL=https://github.com/keptlive/polis/tree/keptlive   # the "Source" link
```

The conversation page then says "Riverton *Community Forum*". Everything
else is built and run as upstream describes.

## Self-hosted sign-in

The admin console signs in with any OpenID Connect provider, through
upstream's settings: `AUTH_ISSUER`, `AUTH_CLIENT_ID` and `AUTH_AUDIENCE`
when the file-server image builds the console, and `AUTH_ISSUER`,
`AUTH_AUDIENCE` and `JWKS_URI` for the server. Auth0, or any other
provider, works as before.

Community Forum's hub can itself be that provider, so a site needs no
login company: the forum's admins sign in to the console with the same
emailed link as on the forum's admin page. In `.env`:

```sh
AUTH_ISSUER=https://forum.example.org/oidc        # exactly this: no trailing slash
AUTH_CLIENT_ID=polis-admin                         # the hub's oidc.clientId
AUTH_AUDIENCE=polis                                # the hub's oidc.audience
JWKS_URI=https://forum.example.org/oidc/jwks
```

Then rebuild the file-server image and restart the server. The hub's
side, nginx, and moving an existing site over from Auth0 (what happens to
the admins' existing logins) are in Community Forum's
[docs/self-hosted-sign-in.md](https://github.com/keptlive/community-forum/blob/main/docs/self-hosted-sign-in.md).

Polis needed no change for this:

- The hub's access token carries `email` and `email_verified: true`, so
  the server never calls `/userinfo`, and a first sign-in finds the
  existing Polis account by its email, as with any provider.
- `iss` and `aud` match `AUTH_ISSUER` and `AUTH_AUDIENCE`, and the token
  has none of the claims of Polis's own participant tokens, so the server
  routes it to the OIDC check (RS256, key by `kid` from `JWKS_URI`).
- The console (oidc-client-ts) renews its token in a hidden frame
  (`prompt=none`) at its redirect address, `window.location.origin`. On a
  Community Forum site that address is the forum's home page, which passes
  `?code=` and `?error=` on to `/home2`. Sign-out uses the hub's
  `end_session_endpoint`.
- `AUTH_CLIENT_ID` must not be `dev-client-id`: with that value the
  console's sign-out skips the provider (upstream's simulator setting).

## Not in this fork

- **The rest of the deployment** is in the Community Forum repository: the
  hub, the forum's own pages, the nginx site, and a
  `docker-compose.override.yml` that publishes the Polis server and the
  participation client on loopback only.
- **Images.** No images are published. The deployment this fork was made
  for runs images of the participation client, the Polis server and the
  file server that were built, and in places patched, on its own server.
  This branch was rebuilt from that deployment's edited source files (see
  Base), with the site's name and storage key turned into build settings
  and the fixes listed above; it has not been built and compared against
  those images.
- Settings, keys and data of any deployment.

## Source

Polis is under the AGPL-3.0. Section 13 asks that people who use a
modified version over a network be offered its source: the conversation
page's footer has a "Source" link (`SOURCE_URL`), and Community Forum's
own pages link to the same place. Link to the branch
(`/tree/keptlive`): a GitHub fork's default branch is upstream's.

## Known limitations

- **Libraries from public CDNs.** Two pages the file-server image builds
  still load code from third parties, as upstream does: the report page
  (`client-report`: Font Awesome from maxcdn.bootstrapcdn.com, d3 from
  d3js.org, Plotly from cdn.plot.ly) and the older participation client
  (`client-participation`: jwt-decode from cdn.jsdelivr.net). The forum's
  own pages and the conversation page (`client-participation-alpha`) link
  to neither, but they are reachable on the Polis server. Serving those
  libraries from the site itself is open work. The admin console's
  `public/embed.html` and `embedReport.html` are upstream's embedding
  examples and load from pol.is.
- A participant token the device already holds is kept, even one issued
  before the server's JWT signing key or issuer changed: the page does not
  swap it for the new server-rendered token (untested what Polis then does
  with the old one).

## Keeping up with upstream

Rebase `keptlive` onto a newer upstream commit. The changes are small and
mostly in files upstream rarely touches; `SurveyForm.tsx`,
`[conversation_id].astro` and `docker-compose.yml` are the likely conflicts.
