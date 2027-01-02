# Decisions

Why Olauda is built the way it is, where the code doesn't say. An entry is edited when a decision changes: git keeps the old one. Sign-in and events explain themselves in [auth-architecture.md](auth-architecture.md) and [event-architecture.md](event-architecture.md).

An entry belongs here if undoing it is expensive, or if it looks like a mistake to someone who doesn't know the reason.

## Domains share no code

`services/app`, `services/auth` and the others copy what a second one needs.

- **Why:** The cost of a dirty abstraction is far higher than that of clean duplication. A shared library couples the release of every domain that uses it and collects the special cases of all of them, while a copy keeps only what its domain needs.
- **Costs:** A fix in copied code has to be made in each copy. Contracts are the exception: a test compares the copied types with the original.
- **Reconsider when:** the same bug has to be fixed in several copies again and again.

## One server, one instance of each service

Docker Compose on a single machine, no cluster and no second API.

- **Why:** It is cheap and simple to run. One instance can keep rate limits, live updates and slots for Gemini in memory instead of in a shared store.
- **Costs:** Requests wait for some seconds while a deployment restarts a service, and a broken machine takes everything down. Better Stack watches from outside and sends an email then.
- **Reconsider when:** one machine is too small for the load, or has to be up more reliably. What is in memory has to move to Redis first.

## Rust for the servers

- **Why:** It uses little memory, which counts on one machine, and the compiler finds errors that would otherwise show while it runs. `sqlx` checks every query against the database's schema as well.
- **Costs:** Long builds.

## Capacitor for the apps

- **Why:** One codebase for the web, iOS and Android. Where it matters, native parts stand in: the tab bar, menus, widgets, sign-in and push.
- **Rejected:** separate native apps, since every feature would be built three times.
- **Reconsider when:** the native parts grow larger than what they share.

## A migration leaves the release before it working

Removing, renaming or requiring something takes two releases.

- **Why:** An earlier release can then run on the newer database, so going back is a way out of a broken one. Undoing migrations was rejected: it loses what was written since, and nobody tests it until it is needed.
- **Costs:** Leftovers stay in the schema for one more release.

## Edits name the revision they started from

Saving a task or a schedule is refused once someone else saved a newer one, and the app asks.

- **Why:** They are sent as a whole, so the later save undid the earlier without anyone noticing. Locking was rejected: people leave forms open. So was merging, since nobody could predict the result.
- **Notes do without:** they are usually changed by the one who wrote them.
- **Apps that send no revision** still save as before, since not everyone updates.

## Private tasks lie among the group's

A task only its author sees is a row of `items` like any other, with `visible_to` set, and every query says whom it asks for.

- **Why:** Checks, files, solutions, widgets and assistants all work with `items`. A second table would need each of them twice, and sharing a private task would mean moving it.
- **Costs:** A query that forgets `visible_to` shows private tasks to everyone. `tests/task_visibility.rs` therefore counts the ones that leave it out.
- **Rejected:** row-level security, since every request shares one database role and the workers act for nobody.

## Uploads are visible before Gemini has checked them, if it is down

Normally a file is checked while it uploads. Without an answer it is shared right away and checked later; a clear violation is then removed and reported.

- **Why:** An outage of Gemini must not keep a class from its worksheets, and the members of a group know each other.
- **Rejected:** hiding such a file until it is checked, which during an outage is the same as refusing it.
- **Reconsider when:** groups of people who don't know each other become common.

## Superadmins are alerted from inside, outages are noticed from outside

The API checks what needs attention and alerts by push and email. Whether a service can be reached is for Better Stack.

- **Why:** A server can't tell that it is down, and a monitor outside doesn't see a missing backup.
- **Rejected:** scheduled GitHub Actions, as they would be a second place to look.

## No folder of decision records

- **Why:** Numbered records pile up, and which ones still hold takes reading all of them. One page that is kept current answers the question faster.
- **Reconsider when:** several teams need to agree on decisions.
