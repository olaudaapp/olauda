# Event Architecture

Services tell each other what changed through events on one broker: Redis
streams in the broker stack (`deploy/broker/`). A call between services asks
for something (the API's calls to the authorization server's service API);
an event tells whoever cares that something already happened. Today the
authorization server (AS) publishes, and the API consumes; every further
service joins the same way.

```
 AS transaction                         broker (Redis)              API instances
┌──────────────────────────┐          ┌───────────────┐         ┌──────────────────┐
│ UPDATE refresh_tokens …  │          │ stream        │ XREAD-  │ consumer group   │
│ trigger: record_event()  │  relay   │ auth:events   │ GROUP   │ `app`: handle,   │
│ INSERT event_outbox      ├─ XADD ──▶│ (7 days)      ├────────▶│ commit, XACK     │
│ COMMIT (+ doorbell)      │          └───────────────┘         └──────────────────┘
└──────────────────────────┘
```

## Rules

- **Outbox, never a direct send.** A service records each event in its own
  database, in the transaction of the change (`event_outbox`, filled by
  `record_event()` from triggers), so an event exists exactly when its change
  committed and no code path can forget it. A relay in the service hands the
  outbox to the broker and deletes what the broker took. Nothing publishes to
  the broker from a request handler.
- **One stream per producer, named after it**: `<domain>:events`
  (`auth:events`). Keys under `<domain>:` belong to that domain alone. Each
  stream entry holds one event as JSON in its `event` field.
- **One consumer group per consuming service**, named after it (`app`). All
  instances of a service share the group, so each event is handled once per
  service, and every service gets every event.
- **At least once.** The relay may hand a batch on again (the broker took it,
  the deletion did not commit), under the same event `id`; a consumer
  acknowledges an event only after its handling committed, and claims what a
  stopped instance left pending. Handlers are idempotent: deleting what is
  already gone, or announcing a live update twice, does no harm. A handler
  whose effect is not idempotent records the event `id` in its transaction
  and skips one it has seen.
- **Events name what changed, never its content**, like live updates: a
  session ended, sign-in methods changed. A consumer that needs state asks
  the producer's API for it. No credential or personal data goes into an
  event.
- **The contract is `asyncapi.json`** beside the producer's `openapi.json`,
  generated from its event types (`UPDATE_OPENAPI=1 cargo test`). Consumers
  copy the types and test the copies against it, as they do for the
  service API.
- **Unknown types are acknowledged and ignored**, so a producer can add a
  type before every consumer handles it. Changing or removing a field that
  consumers read is a breaking change: add a new type instead, and remove the
  old one once no consumer reads it.
- **Loss costs nothing lasting.** Streams keep entries for seven days. A
  consumer that was away longer, or a broker that lost its data, misses
  events; every handler is written so that the state catches up anyway (an
  ended web session ends at its next refresh). Events are for promptness,
  never the only path to correctness.

## Producing: the outbox relay

`services/auth/server/src/events/relay.rs`, one per instance:

1. Listens on the doorbell `event_outbox` (a payload-free `NOTIFY` sent by
   `record_event()`, once per transaction) and looks on its own every five
   seconds, which covers a doorbell rung while it reconnected.
2. Takes up to 100 rows, oldest first, `FOR UPDATE SKIP LOCKED`, so several
   instances relay side by side without handing on the same row.
3. Adds them in one `MULTI`/`EXEC` (all or nothing) with `XADD … MINID ~`,
   which trims entries older than seven days.
4. Deletes the rows and commits.

Within a transaction identical events are recorded once
(`UNIQUE (transaction_id, payload)`): revoking a session updates every token
of its family, yet is one `sessionEnded`. The superadmin overview shows the
outbox as the job `auth-event-outbox`, overdue when an event waits longer
than five minutes, which means the broker cannot be reached.

## Consuming: consumer groups

`services/app/server/src/common/event_consumer.rs` is the mechanics, the
same for every stream the API reads; a module brings a `Subscription`
(stream, group, field) and an `EventHandler`
(`identity::auth_events` for `auth:events`).

1. Joins the group at the stream's first entry (`XGROUP CREATE … 0
   MKSTREAM`), so events published before the API first ran count too.
2. Reads up to 100 new entries, blocking five seconds (`XREADGROUP … >`),
   hands them to the handler as one batch, and acknowledges them (`XACK`)
   once the handler committed. An entry that is no event is logged and
   acknowledged, so it is not delivered again.
3. Every 30 seconds claims entries pending for over a minute (`XAUTOCLAIM`),
   whether a stopped instance left them or a batch of its own failed, and
   gives up on one delivered more than ten times. It forgets consumers of
   earlier containers once they hold nothing and were idle for an hour.

Each process consumes under a name of its own (host name and a random
suffix), so a restarted container never takes over what its predecessor
held unseen. The superadmin overview shows the group as the job
`auth-event-consumer`: entries not delivered or not acknowledged for five
minutes, and one when the broker cannot be asked.

## The broker

Redis in a stack of its own (`deploy/broker/compose.yaml`), on the internal
network `olauda-broker`, which only services that publish or consume join,
with its data on the server's volume `olauda-broker-data`.

- **Durable before it answers**: append-only file with `appendfsync always`,
  since a relay deletes its outbox rows once the broker answered. The volume
  of events is small; durability costs nothing noticeable.
- **Never evicts**: `maxmemory-policy noeviction`. A full broker refuses new
  events, which then wait in the outboxes, and the backlog shows it.
- **A user per service, the default user off.** A producer may only add to
  its own streams (`+xadd %W~auth:*`); a consumer may only read and
  acknowledge the streams it consumes (`+xreadgroup +xack +xautoclaim …
  %RW~auth:events`) and can neither add, trim nor delete entries. So no
  service can forge another's events, and the events need no signature. The
  stack holds only the passwords' SHA-256 hashes; each password lives in the
  `EVENT_BROKER_URL` of its own service's stack.
- **Each stack starts without it.** The servers listen and serve without the
  broker and connect once it answers; events wait in the outbox meanwhile.

## Adding a service

A new producer `<domain>`:

1. A migration with `event_outbox` and `record_event()` (copy them from
   `services/auth/db/migrations/0007_event_outbox.sql`), and the triggers or
   statements that record its events.
2. Its event types, the relay and the `asyncapi.json` test (copy them from
   `services/auth/server/src/events*`), with `STREAM = "<domain>:events"`.
3. A broker user `<domain>` with `+ping +multi +exec +discard +xadd
   %W~<domain>:*`, its hash in the broker stack's `.env`, its password in
   the service's `EVENT_BROKER_URL`, and the service on the `broker`
   network.

A new consumer of a stream:

1. Its copies of the producer's event types with the contract test, a
   handler and a `Subscription` with its own group (copy `event_consumer.rs`
   into a new domain; within the API, add a module beside
   `identity::auth_events`).
2. The read permissions on that stream for its broker user (see the `app`
   user in `deploy/broker/compose.yaml`).
3. A row for its group in the superadmin overview's background jobs.
