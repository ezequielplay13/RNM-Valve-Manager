# Multi-user collaboration — GitHub-only architecture

## Functional rule

- One editor at a time for a Master within cooperating RNM application clients.
- Different Masters may be edited concurrently.
- Viewing remains possible when another user holds a lease.
- A transfer requires both source and destination Master leases.

## Proposed edit leases

Each Master has an optional lease with holder identity, unique session ID and expiry. The browser reads the private canonical JSON state and acquires all required leases in one version-checked update. It renews existing leases while actively editing, checks ownership and expiry before every save, and releases on save/cancel. Abandoned leases can be reclaimed after expiry. Conflicting acquisitions must reload the latest state and refuse an occupied Master rather than overwriting it.

Different Masters can have distinct active leases, although changes to the same canonical JSON file must still be committed sequentially using optimistic concurrency. If the file SHA has changed, fetch fresh state and revalidate the possibly unrelated change. A cross-Master transfer commits both location changes and its history together or fails without any changes.

## Presence

Presence and online indicators are best-effort, based on recent cooperative activity; they cannot establish an exact real-time count. Use polling/short leases with conservative frequency to avoid excessive GitHub API calls and commits. Show the lease holder when a Master is occupied. No user is granted edit access merely by being shown online.

## Safety boundary

GitHub Pages is static. GitHub API file SHA checks prevent accidental lost updates among cooperating clients; they do not enforce application lease rules, user session expiry, or append-only history against direct repository edits. Any collaborator with repository write access may bypass the UI. Do not market the application as having server-enforced locks, tamper-proof history or exact live presence. Keep operational mode disabled until individual authentication and concurrency have been validated.

## Tests

- Two users attempt to edit one Master: only one cooperating client acquires the lease.
- Two users edit different Masters: both compatible edits survive version conflicts.
- A transfer cannot leave partial state if either Master is unavailable.
- A stale writer cannot overwrite a more recent state.
- An offline/closed session expires; another user can reclaim it.
- Observation and location history are appended atomically and old notes remain visible.
- Unauthorized users cannot fetch the private JSON; revoked accounts lose access.

Do not store actual RNM data, credentials, or operational history in the public code repository.
