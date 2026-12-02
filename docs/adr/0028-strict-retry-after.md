# 0028. Strict Retry-After parsing
Status: Accepted   Date: 2026-12-02

Context: A 429 is `rate_limited` and retryable. Callers schedule retries from `retryAfterMs`, so
a wrong value is worse than none (FR-025). Loose parsers read `1.5` or `2x` as numbers.

Decision: `Retry-After` is accepted only as whole delta-seconds (`^\d+$`) or an IMF-fixdate
(`Sun, 06 Nov 1994 08:49:37 GMT`). A date in the past gives 0. Anything else, or a missing
header, leaves `retryAfterMs` undefined.

Consequences: No guessed delays. The obsolete RFC 850 and asctime date forms read as "no hint";
add them if a server sends them.

Alternatives: `Number()` / `Date.parse()` on any text: accepts fractions and junk.

Links: FR-025; contracts/errors.md (`rate_limited`); `src/errors/map.ts`; diagrams/error-kinds.md;
commit a3510f6.
