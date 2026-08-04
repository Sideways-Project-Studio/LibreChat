# Spotify Listening Dashboard — Current Implementation

Point LLMs/agents at this file for accurate context about what is already built in LibreChat.

## Purpose

Personal Spotify dashboard inside LibreChat that:

1. Connects a user’s Spotify account via OAuth
2. Imports recently played tracks into MongoDB
3. Runs background sync on a schedule
4. Enriches unique tracks with vibe data from **ReccoBeats** + **Last.fm**
5. Shows listens + sync history in a Music tab UI

Spotify’s own `/audio-features` API is **not used** (returns 403 for this app; disabled after testing).

---

## High-level architecture

```
client (SpotifyView)
  → data-provider endpoints/hooks
    → api/server/routes/spotify.js  (thin Express wrapper)
      → packages/api/src/spotify/*  (handlers, OAuth, sync, vibe enrichment)
        → packages/data-schemas Spotify methods/models
          → MongoDB collections
```

| Layer                      | Location                              | Role                                          |
| -------------------------- | ------------------------------------- | --------------------------------------------- |
| UI                         | `client/src/components/Spotify/`      | Music dashboard                               |
| Client data                | `client/src/data-provider/Spotify/`   | React Query hooks                             |
| Shared API types/endpoints | `packages/data-provider/src/`         | URLs, DTOs, query keys                        |
| Backend logic (TS)         | `packages/api/src/spotify/`           | OAuth, import, scheduler, vibe                |
| Thin JS routes             | `api/server/routes/spotify.js`        | Mounts handlers                               |
| Scheduler bootstrap        | `api/server/services/Spotify/sync.js` | Starts background sync                        |
| DB                         | `packages/data-schemas`               | Schemas/methods for listens, sync logs, vibes |

Route mount: `/api/spotify` in `api/server/index.js`.

Sidebar: Music/Spotify link via `SIDEBAR_MENU_IDS.spotify` → `/spotify`.

---

## Environment variables

From `.env` / `.env.example`:

| Variable                          | Required | Notes                                                        |
| --------------------------------- | -------- | ------------------------------------------------------------ |
| `SPOTIFY_CLIENT_ID`               | yes      | Spotify Developer app                                        |
| `SPOTIFY_CLIENT_SECRET`           | yes      | Spotify Developer app                                        |
| `SPOTIFY_REDIRECT_URI`            | optional | Defaults to `${DOMAIN_SERVER}/api/spotify/oauth/callback`    |
| `SPOTIFY_SYNC_ENABLED`            | optional | Default on; set `false` to disable scheduler                 |
| `SPOTIFY_SYNC_INTERVAL_MINUTES`   | optional | Default `15`, clamped 5–60                                   |
| `LASTFM_API_KEY`                  | optional | Enables Last.fm tags/metadata; without it Last.fm is skipped |
| `JWT_SECRET`                      | yes      | Used to sign Spotify OAuth state                             |
| `DOMAIN_CLIENT` / `DOMAIN_SERVER` | yes      | OAuth redirects + callback                                   |

Redirect URI must be registered in the Spotify Developer Dashboard.

Spotify Development Mode limits apply (Premium for app owner, limited authorized users).

---

## Auth / OAuth

- Flow: Authorization Code
- Scope used: recently played (`user-read-recently-played`)
- Tokens stored encrypted in LibreChat `Token` collection:
  - `identifier: 'spotify'` — access token
  - `identifier: 'spotify:refresh'` — refresh token
- CSRF cookie + JWT state (`audience: librechat-spotify`)
- Endpoints:
  - `GET /api/spotify/oauth/connect` (auth required)
  - `GET /api/spotify/oauth/callback`
  - `DELETE /api/spotify/connection`
  - `GET /api/spotify/status` → `{ configured, connected }`

---

## API endpoints

All except OAuth callback require JWT auth.

| Method   | Path                                | Behavior                                                                                         |
| -------- | ----------------------------------- | ------------------------------------------------------------------------------------------------ |
| `GET`    | `/api/spotify/status`               | Configured + connected flags                                                                     |
| `GET`    | `/api/spotify/oauth/connect`        | Returns `{ authorizationUrl }`                                                                   |
| `GET`    | `/api/spotify/oauth/callback`       | Exchanges code, stores tokens, redirects to client OAuth success/error                           |
| `DELETE` | `/api/spotify/connection`           | Deletes Spotify tokens                                                                           |
| `POST`   | `/api/spotify/import`               | Body `{ hours }` (1–168). Fetches recent plays, upserts DB, enriches vibes, writes sync log      |
| `GET`    | `/api/spotify/listens?hours=`       | Returns up to **50** listens (newest first) with attached vibe                                   |
| `GET`    | `/api/spotify/analysis?start=&end=` | Returns up to **500** stored listens in an ISO timestamp range, oldest first, with attached vibe |
| `GET`    | `/api/spotify/sync-logs`            | Returns last **3** sync runs                                                                     |

Spotify Web API recent-plays hard limit: **50 tracks** per request.

---

## MongoDB collections

### `SpotifyListen`

One document per user listen event (idempotent on tenant + user + track + playedAt).

Fields include:

- `userId`, `tenantId`
- `spotifyTrackId`, `trackName`, `artists[]`, `album`, `durationMs`, `explicit`
- `externalUrl`, `playedAt`, `context?`
- timestamps

Indexes:

- unique: `{ tenantId, userId, spotifyTrackId, playedAt }`
- query: `{ tenantId, userId, playedAt: -1 }`

### `SpotifySyncLog`

TTL ~30 days. One entry per manual/scheduled sync for a user.

Fields:

- `source`: `manual` | `scheduled`
- `status`: `success` | `error`
- `imported`, `existing`, `fetched`
- `reccoStats`, `lastFmStats` → `{ matched, missing, failed, skipped }`
- `bothMatched`
- `error?`, `syncedAt`

UI shows only the latest **3**.

### `SpotifyVibe`

Cached per unique track per user (not per listen).

Fields:

- `spotifyTrackId`, `isrc?`
- `metrics?` — ReccoBeats numeric features
- `summary?` — derived `{ label, positivity, intensity }` from valence/energy
- `tags?` — Last.fm top tags (`name`, `count`)
- `lastFm?` — Last.fm metadata (`listeners`, `playcount`, `durationMs`, `url`, `mbid`, `albumTitle`, `wikiSummary`)
- `reccoEnrichedAt?`, `lastFmEnrichedAt?`
- Schema also has unused/legacy `spotifyMetrics` / `spotifyMeta` / `spotifyEnrichedAt` fields from a disabled Spotify audio-features attempt

Unique index: `{ tenantId, userId, spotifyTrackId }`

`getSpotifyListens` joins vibes onto listens by `spotifyTrackId`.

Daily analysis sends the selected browser-local day as UTC `start` and exclusive `end`
timestamps. The API accepts ranges up to 25 hours so daylight-saving transition days
remain valid.

---

## Sync behavior

### Manual import

`POST /import` with lookback hours:

1. Fetch Spotify recently played
2. Upsert listens
3. Enrich vibes for unique track IDs in that batch
4. Write sync log

### Scheduled sync

- Started by `initializeSpotifySync()` on API boot
- Finds users with non-expired `spotify:refresh` tokens (`listSpotifySyncUsers`, system/cross-tenant)
- For each user (tenant context): fetch recent plays from epoch filter, upsert, enrich, log
- Interval from `SPOTIFY_SYNC_INTERVAL_MINUTES` (default 15m), startup delay ~10s
- Registered as shutdown task

---

## Vibe enrichment

Implementation: `packages/api/src/spotify/vibe.ts`

### ReccoBeats (numeric vibe)

- `GET https://api.reccobeats.com/v1/audio-features?ids=<spotifyTrackIds>`
- No API key
- Stores: acousticness, danceability, energy, instrumentalness, key, liveness, loudness, mode, speechiness, tempo, valence (+ isrc when present)
- Derived mood label from valence/energy:
  - high valence + high energy → `happy`
  - high valence + low energy → `calm`
  - low valence + high energy → `intense`
  - low valence + low energy → `melancholic`
- Skips tracks that already have `metrics`

### Last.fm (social tags + metadata)

- Requires `LASTFM_API_KEY`
- Per track (throttled ~210ms):
  - `track.getInfo`
  - `track.getTopTags`
- Merges tags (up to 20), stores listeners/playcount/wiki/etc.
- Skips tracks that already have `lastFm`
- Without API key: all Last.fm stats marked `skipped`

### Explicitly disabled

- Spotify `/v1/audio-features` and `/v1/tracks` metadata enrichment were tested and return **403** for this app; code path removed/disabled. Do not re-enable expecting BPM from Spotify.

Outbound HTTP uses LibreChat SSRF-safe agents.

---

## Frontend UI

`client/src/components/Spotify/SpotifyView.tsx`

- Connect / disconnect Spotify
- Hours input (1–168) + Import button
- **Sync history**: last 3 runs (imported count, ReccoBeats/Last.fm provider stats)
- **Recent listens**: up to 50 songs, each showing:
  - **Spotify** section: album, duration, explicit, context, playedAt
  - **Last.fm** section: listeners, plays, album, tags, wiki snippet (when present)
  - **ReccoBeats** section: mood, BPM, key/mode, energy, positivity, danceability, acousticness, instrumentalness, speechiness, liveness, loudness, ISRC
- **Daily listening analysis**:
  - Native date picker using the browser's local calendar day
  - Summary cards for listen count, average BPM, average energy, and dominant vibe
  - Three aligned SVG timelines for BPM, energy, and positivity
  - Vibe-colored points with mouse and keyboard details
  - Listens without ReccoBeats metrics remain in the total but are not averaged or plotted

Localization keys live in `client/src/locales/en/translation.json` under `com_spotify_*` / `com_ui_spotify`.

---

## Important constraints / gotchas

1. Spotify recently-played max is 50 items; longer history is built by repeated syncs over time.
2. Listens are deduped by track + playedAt; vibe is cached per track.
3. ReccoBeats coverage is incomplete (some track IDs missing).
4. Last.fm match quality depends on artist/title string matching; many tracks have metadata but few/no tags.
5. Docker local override bind-mounts `packages/*/dist` so rebuilds of `@librechat/api` / data-schemas / data-provider must be rebuilt for the container to pick them up.
6. Do not leave duplicate empty `LASTFM_API_KEY=` lines in `.env` (last empty value can wipe the real key when loaded).
7. Tenant isolation applies to Spotify models/methods.
8. Daily analysis is capped at 500 stored listens per selected day.

---

## Key source files

```
packages/api/src/spotify/handlers.ts
packages/api/src/spotify/service.ts
packages/api/src/spotify/scheduler.ts
packages/api/src/spotify/vibe.ts
packages/api/src/spotify/index.ts
api/server/routes/spotify.js
api/server/services/Spotify/sync.js
packages/data-schemas/src/schema/spotify.ts
packages/data-schemas/src/schema/spotifySync.ts
packages/data-schemas/src/schema/spotifyVibe.ts
packages/data-schemas/src/methods/spotify.ts
packages/data-schemas/src/types/spotify.ts
packages/data-provider/src/types/spotify.ts
packages/data-provider/src/api-endpoints.ts
packages/data-provider/src/data-service.ts
packages/data-provider/src/keys.ts
client/src/components/Spotify/SpotifyView.tsx
client/src/data-provider/Spotify/
```

---

## What is NOT implemented

- Spotify audio-features / recommendations / related-artists (deprecated/blocked)
- AcousticBrainz / MusicBrainz enrichment
- Playback / Web Playback SDK
- Playlist creation
- Cross-user shared listening feeds
- Unlimited listen list UI (capped at 50 in view; DB retains more)
- Multi-day or cross-day listening analysis
- Unlimited sync history UI (capped at 3 in view; DB retains ~30 days)
