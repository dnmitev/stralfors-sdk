# Local check decision flow

Status: **implemented** (phase 06; party rule paths confirmed in phase 10, D-RULES-PARTY-SEGMENT).

Shows: how `localCheck` decides, per rule and criterion, whether to emit a finding. Every "no"
or "uncertain" branch ends in silence; the server dry run decides those cases.

Covers: FR-013, FR-014; ADR 0033, 0034; drift D-RULES-DOTNET-PATTERNS, D-RULES-UNKNOWN-KINDS,
D-RULES-ARRAY-MARK, D-RULES-DECIMAL-BOUNDS, D-RULES-PARTY-SEGMENT.

Drawn from: `src/helpers/local-check.ts` (`localCheck`, `violates`, `patternViolated`,
`compile`, `matches`), `src/helpers/rules.ts` (`parseRules`, `hintFor`).

```mermaid
flowchart TD
  start([rule from parseRules]) --> dep{dependency child?}
  dep -- yes --> parent{every parent value present?}
  parent -- no --> skip([no finding])
  parent -- yes --> walk
  dep -- no --> walk["walk path<br/>keys matched in any casing"]
  walk --> crit{criterion kind}

  crit -- required --> anyreq{AnyRequired child<br/>or OptionalWhen?}
  anyreq -- yes --> skip
  anyreq -- no --> absent{"absent, null, '' or []<br/>under any casing?"}
  absent -- yes --> find([finding + hint])
  absent -- no --> skip

  crit -- "unknown, array mark,<br/>other uncertain kinds" --> skip

  crit -- value kinds --> exact{"exact key present,<br/>not null, not ''?"}
  exact -- no --> skip
  exact -- yes --> kind{kind}
  kind -- "valid items<br/>(case-insensitive)" --> certain
  kind -- "min / max value<br/>(exact decimal)" --> certain
  kind -- "date not in past<br/>(one-day margin;<br/>invalid today: off)" --> certain
  kind -- "numeric, decimal,<br/>max count, unique" --> certain
  kind -- pattern --> pat

  subgraph pat["pattern (ADR 0034)"]
    direction TB
    s1{"string value,<br/>at most 500 chars?"} -- no --> pskip([no finding])
    s1 -- yes --> s2{"pattern safe?<br/>at most 500 chars, no .NET-only syntax,<br/>no risky shape, compiles,<br/>not blacklisted"}
    s2 -- no --> pskip
    s2 -- yes --> s3{"non-ASCII value with<br/>Unicode-sensitive pattern?"}
    s3 -- yes --> pskip
    s3 -- no --> s4{"timed matches left<br/>(500 per call)?"}
    s4 -- no --> pskip
    s4 -- yes --> s5["vm runInContext<br/>constant script re.test(s)<br/>20 ms timeout"]
    s5 -- overran --> bl["blacklist pattern"] --> pskip
    s5 -- matched --> pskip
    s5 -- "no match" --> pfind([finding + hint])
  end

  certain{certainly violated?} -- yes --> find
  certain -- no --> skip
```
