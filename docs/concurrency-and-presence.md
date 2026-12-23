# Multi-user presence and Master-scoped editing locks

## Decision

The RNM Valve Manager uses **one exclusive editing lock per Master**.

- One user at a time may edit a given Master.
- Different users may edit different Masters concurrently.
- Read-only viewing remains available while a Master is locked.
- A write must be rejected unless the authenticated user holds the lock for every affected Master.

## User experience

When a user opens a Master for editing, the frontend requests its lock. If another user owns it, the interface remains read-only and shows who is editing and when the lock expires. The user can retry after the lock is released or expires.

The lock is renewed while the editor is active. Saving, cancelling or leaving edit mode releases it. If the browser closes or loses connectivity, the lease expires automatically.

## Operations involving two Masters

Moving a valve between Masters affects both source and destination. The backend must acquire both locks atomically in a deterministic order. If either lock is unavailable, the whole operation is rejected without changing any JSON data.

## Server enforcement

Locks are authoritative on the backend, not in browser state. Every mutation checks lock ownership server-side. The backend serializes JSON writes and uses atomic file replacement to avoid partial writes or lost updates.

Initial deployment assumes a single active backend instance. If the backend is scaled to multiple instances, an in-memory lock manager is not sufficient; shared atomic lock coordination is required.

## Presence

Presence is separate from edit locks. Authenticated clients send periodic heartbeats. A user is displayed as online only while the last heartbeat is within the configured timeout. Presence never grants write access.

## Proposed endpoints

- `POST /api/presence/heartbeat`
- `GET /api/presence`
- `POST /api/masters/{id}/lock`
- `POST /api/masters/{id}/lock/renew`
- `DELETE /api/masters/{id}/lock`
- `GET /api/masters/{id}/lock`

## Security

The GitHub repository is public and must never contain real user accounts, passwords, operational JSON data, IP inventories or valve history. These belong only in protected server-side storage and must be backed up.
