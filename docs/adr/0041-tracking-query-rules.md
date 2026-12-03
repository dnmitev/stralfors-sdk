# 0041. Tracking search takes exactly one key, checked at compile time and at run time
Status: Accepted   Date: 2026-12-03

Context: A search is by invoice number, external document reference or document id (FR-021,
FR-031). The send answer does not carry the tracking document id, and one invoice number can match
several documents (D-TT-IDS-NOT-FROM-SEND). Search values and document ids can be business
references, and a history id is placed in the URL path (Story 6 #1, #5).

Decision: `TrackQuery` is a union that allows exactly one key at compile time. At run time the
client checks again: zero or several keys name all three fields; a blank or whitespace-only value,
a blank `lastDocumentId` or a `channelId` that is not a safe integer names that field. Each case is
one local `request_invalid` that names fields, never values. Non-blank values are sent as given,
never trimmed. `history` refuses a blank id and percent-encodes the id into a single path segment.
A search returns every match in server order; a null list is an empty page (D-TT-NULL-DOCUMENTS).
Both operations are GETs and replay once on a 401 (ADR 0026).

Consequences: JavaScript callers and casts are caught at run time too. An id cannot change the
route. Callers choose among several matches themselves.

Alternatives: Pick the first key when several are given: silently searches the wrong thing.
Trim values: changes what the caller asked for. Return only the first match: wrong after a resend.

Links: FR-021, FR-031, FR-034, Story 6 #1, #2, #5; drift D-TT-IDS-NOT-FROM-SEND,
D-TT-NULL-DOCUMENTS; ADR 0026, 0036; `src/tracking/api.ts`, `src/types/tracking.ts`;
diagrams/tracking-outcome.md; commits 1429955, 533972d, 802b337.
