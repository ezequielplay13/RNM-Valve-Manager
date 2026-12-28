# Multi-user collaboration — GitHub-only architecture

## Functional rule

- One editor at a time for a Master within cooperating RNM application clients.
- Different Masters may be edited concurrently.
- Viewing remains possible when another user holds a lease.
- A transfer requires both source and destination Master leases.

## Implemented edit leases

Each Master has an optional lease with holder identity, a non-secret edit identifier and expiry. Never put authentication or session credentials in leases. Lease metadata is public and remains in Git history. The browser reads the public canonical JSON state and acquires all required leases in one version-checked update. A lease expires after 3 minutes and is renewed every minute while the edit popup is active and visible. It checks ownership and expiry before every save, and releases on save or closing the popup. Abandoned leases can be reclaimed after expiry. Conflicting acquisitions must reload the latest state and refuse an occupied Master rather than overwriting it.

Different Masters can have distinct active leases, although changes to the same canonical JSON file must still be committed sequentially using optimistic concurrency. If the file SHA has changed, fetch fresh state and revalidate the possibly unrelated change. A cross-Master transfer checks source ownership, acquires/checks the destination in the atomic versioned transfer, and releases both in the same successful commit. If either is unavailable, no transfer or history is written.

## Presence

Presence and online indicators are best-effort, based on recent cooperative activity; they cannot establish an exact real-time count. Authenticated browsers poll every 20 seconds and anonymous browsers read raw public JSON every 45 seconds while visible; manual refresh is also available. Raw public reads may have CDN delay. Show the lease holder when a Master is occupied. No user is granted edit access merely by being shown online.

## Safety boundary

GitHub Pages is static. GitHub API file SHA checks prevent accidental lost updates among cooperating clients; they do not enforce application lease rules, user session expiry, or append-only history against direct repository edits. Any collaborator with repository write access may bypass the UI. Do not market the application as having server-enforced locks, tamper-proof history or exact live presence. Test actual individual authentication and concurrent access before entering operational data.

## Tests (automated simulations plus required live acceptance)

- Two users attempt to edit one Master: only one cooperating client acquires the lease.
- Two users edit different Masters: both compatible edits survive version conflicts.
- A transfer cannot leave partial state if either Master is unavailable.
- A stale writer cannot overwrite a more recent state.
- An offline/closed session expires; another user can reclaim it.
- Observation and location history are appended atomically and old notes remain visible.
- Anonymous visitors can fetch the public JSON but cannot write; revoked accounts retain public read access only.

Only store data and history approved for public disclosure. Never put credentials or sensitive infrastructure information in the public repository.

