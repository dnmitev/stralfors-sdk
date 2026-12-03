# Tracking outcome

Status: **implemented** (phase 08; unchanged through phase 10).

Shows: how a channel status becomes an outcome class, how a document's outcome comes from its last
channel, and which data the raw operations and the outcome helper return.

Covers: FR-021, FR-022, FR-023, Story 6 #1–#7; ADR 0039, 0040, 0041; drift
D-TT-STATUS-VOCABULARIES, D-TT-FALLBACK-LAST-WINS, D-TT-PAPER-INVISIBLE, D-TT-CHANNEL-NAMES,
D-TT-NULL-DOCUMENTS, D-TT-IDS-NOT-FROM-SEND.

Drawn from: `src/tracking/api.ts`, `src/helpers/tracking-map.ts`, `src/types/tracking.ts`.

## Channel status to outcome class

```mermaid
flowchart TD
  s([raw channel status]) --> n["remove whitespace, lower-case"]
  n --> ex{"exact known name?"}
  ex -- "Delivered, VerifiedDelivered, Opened,<br/>FeedbackReceived, payment states" --> del[delivered]
  ex -- "Rejected" --> ref[refused]
  ex -- "Cancelled, Deleted, Error,<br/>FileEmpty, ValidationFailed" --> fail[failed]
  ex -- "Registered, RegisteredInFile, Processing,<br/>Test, PrintFileCreated, ProductionFileCreated" --> inp[in_progress]
  ex -- no --> pre{"prefix family?"}
  pre -- "signorder…" --> del
  pre -- "printing…, enveloping…, reprints…,<br/>postprocessing… (paper: never delivered)" --> inp
  pre -- no --> unk[unknown]
```

## Document outcome

```mermaid
flowchart LR
  d([TrackedDocumentRaw]) --> c{"any channels?"}
  c -- no --> u[unknown]
  c -- yes --> last["outcome of the last channel<br/>(latest fallback attempt)"]
  last --> ex1["e.g. e-mail Rejected → paper Printing…<br/>document = in_progress"]
```

## Raw vs helper paths

```mermaid
flowchart TD
  q([TrackQuery]) --> chk{"exactly one key, non-blank;<br/>lastDocumentId non-blank;<br/>channelId safe integer"}
  chk -- fails --> inv["request_invalid<br/>names fields, never values"]
  chk -- ok --> search["tracking.search<br/>GET, values sent as given"]
  hid([documentId]) --> hchk{"non-blank?"}
  hchk -- no --> inv
  hchk -- yes --> hist["tracking.history<br/>GET, id percent-encoded into one path segment"]
  search --> page["TrackPage, raw<br/>all matches, null list → []<br/>full answer incl. recipient data,<br/>free-text statuses, statusComments"]
  hist --> raw2["DocumentHistory, raw<br/>full answer incl. history messages"]
  page --> helper["trackedDocument (helper, pure)<br/>allow-list copy"]
  helper --> out["TrackedDocument<br/>documentId, outcome,<br/>channels: channelId, channelName, status, outcome"]
  helper --> mask{"status is a known name or<br/>one word of 1–64 letters?"}
  mask -- yes --> keep["status kept as received"]
  mask -- no --> other["status = 'other'<br/>(outcome still from raw status)"]
  helper -. "never copied" .-> drop["statusComments, history messages,<br/>any other field"]
```

Known gap (accepted by the spec): a status that is one bare word passes the single-word rule.

Rich view: [tracking-outcome.html](tracking-outcome.html) (Archify 3.2.0, Apache-2.0; candidate in
[tracking-outcome.archify.json](tracking-outcome.archify.json)). It draws the raw vs helper paths.
Automated checks passed; not visually reviewed. The Mermaid above is the source of truth.
