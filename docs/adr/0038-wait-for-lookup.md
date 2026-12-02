# 0038. waitForLookup polls a bounded number of times and returns pending at the limit
Status: Accepted   Date: 2026-12-03

Context: A lookup result is ready after a short time, but pending may also mean an unknown id
(ADR 0035), so polling must stop. Callers must be able to cancel (FR-017, ADR 0009).

Decision: `waitForLookup(read, { attempts, intervalMs, signal })` calls `read` until it is done, at
most `attempts` times (default 10), sleeping `intervalMs` between reads (default 1000). At the limit
it returns the last pending read; it does not throw. `attempts` and `intervalMs` must be finite
numbers above zero, checked before the first read (`config` naming the field). `signal` is passed to
every read. An abort rejects at once with `cancelled` (operation `waitForLookup`): before a read,
after a read and before the sleep, and during the sleep. It works with both plain and extended
reads.

Consequences: Waiting ends in a known time. Callers decide what a final pending means; docs suggest
starting a new lookup. No backoff: a fixed interval is enough for this short wait.

Alternatives: Throw a timeout error at the limit: turns an expected answer into an error. Unbounded
polling: never ends on an unknown id. Exponential backoff: more options for little gain.

Links: FR-017; Story 5 #5; ADR 0009, 0035; contracts/public-api.md (helpers); `src/helpers/wait.ts`;
diagrams/lookup-lifecycle.md; commits bcfa426, 0b4c89e, 063fee4.
