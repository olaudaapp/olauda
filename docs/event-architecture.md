# Event Architecture

Services tell each other what happened through events on Redis streams (`deploy/broker/`). A call to another service's API only asks for something. Today the authorization server (AS) publishes and the API consumes.

```
change + event_outbox row (one transaction) → relay → stream auth:events → consumer group app → handle, commit, XACK
```

## Rules

- **Outbox.** `record_event()` stores the event in the transaction of its change, from a trigger wherever every path that makes the change must be covered. Only the service's relay talks to the broker.
- **One stream per producer** (`<domain>:events`), **one group per consuming service**, named after it.
- **At least once.** Handlers are idempotent by their effect, or record the event `id` in their transaction. They acknowledge only after the commit, and also acknowledge types they don't know, so a producer can add one first.
- **Events name what changed, never its content.** No personal data, no secrets. A consumer that needs state asks the producer's API.
- **Losing one costs nothing lasting.** Streams keep seven days. Events make a change arrive promptly; correctness never depends on them (an ended web session also ends at its next refresh).
- **The contract is the producer's `asyncapi.json`**, generated from its event types. Consumers copy the types and test the copies against it. Never change a field consumers read: add a new type, and remove the old one once nobody reads it.

## Decisions

- The relay deletes outbox rows once the broker answered, so the broker writes to disk first (`appendfsync always`) and never evicts. A full broker refuses events, which then wait in the outbox.
- Within a transaction identical events are recorded once (`UNIQUE (transaction_id, payload)`): revoking a session updates every token of its family, yet is one `sessionEnded`.
- Consumer groups start at the stream's first entry, so events from before the first start count. Every process has a random consumer name, so a new container never takes over what its predecessor held unseen; `XAUTOCLAIM` picks that up.
- Each service has a broker user that can only add to its own streams and only read those it consumes. That is why events need no signature. The broker stack holds only password hashes; the password is in the service's `EVENT_BROKER_URL`.
- Servers start and serve without the broker.
- Outbox and consumer group each show their backlog in the superadmin's background jobs.

## Adding a producer

1. `event_outbox`, `record_event()` and the triggers, copied from `services/auth/db/migrations/0007_event_outbox.sql`.
2. Event types, relay and `asyncapi.json` test, copied from `services/auth/server/src/events*`.
3. A broker user `+ping +multi +exec +discard +xadd %W~<domain>:*` in `deploy/broker/compose.yaml`, its hash in that stack's `.env`, and the service on the `broker` network.

## Adding a consumer

1. Copies of the event types with the contract test, a `Subscription` and an `EventHandler` (within the API beside `identity::auth_events`; a new domain copies `common/event_consumer.rs`).
2. Read permission on the stream for its broker user, like `app`'s.
3. A row for its group in the superadmin's background jobs.
