# Phase 10 audit — ATTENTION (83)

Final audit (T120). Scope: T106–T119, T113a/T113b, VERSION fix. Commits since phase-09 ADR 7b13e44:
3915c80 (test), 0e29be1 (feat), dccf221 (tasks), 63ad456 (D-01 ruling), 1b3e773 (test), be9157f (feat),
2cf21d0 (docs), e8b85b3 (feat), f24fd8c (test), fc656e6 (fix). Ids: FR-029, FR-030, FR-032, FR-033,
FR-036, FR-038, FR-041, Story 4 #6, SC-001…SC-011. Tasks: every task T001–T119 ticked; T120 (this
audit) and T121 (ADR writer) open.

| # | Check | Result | Evidence |
|---|---|---|---|
| 1 | Traceability | PASS | New tests carry ids: errors.property (FR-041 b, SC-004), digits (FR-038), doc-examples (SC-011), consumers (FR-032, FR-041 a), cancel row (FR-026), document/omni-reads/lookup test-d (FR-036, D-01), version (FR-032). Scripts T112/T113 (FR-041 c, FR-033) are opt-in tools, exercised by running them (contract-drift) or by review (live:check). FR-029/FR-030/Story 4 #6 are docs requirements: README "PROD warning", validation.md "Rule trees". |
| 2 | TDD evidence | PASS | Temp worktree (removed). 3915c80: 6 failed / 1270 — digits ×4 `digitsOnly is not a function` (new export), doc-examples ×2 checker script missing / exit 1; typecheck red on the missing export only. 1b3e773: test:types 8 failures, all `"party" does not satisfy keyof Party` / flat-form `@ts-expect-error` unused, i.e. the asserted shape. f24fd8c: green at its own commit (2/2; both versions 0.0.0), declared in its message; the fix commit is `fix(…)`, not `feat`. Accepted: the pin becomes live at the first `changeset version` bump (see judged items). |
| 3 | Role separation | PASS | `npm run commit-roles -- --range 7b13e44..HEAD` exit 0; `--range ccb1ccb..HEAD` (whole feature, 86 commits) exit 0. Test commits touch test/** + tasks.md only; feat/fix commits touch src/**, scripts/**, etc/**, config only. D-01 conditions met in 1b3e773: wrap-only fixture edits, no assertion removed, no cast/any, flat-form and payee/accountingContact pins added, local-check-audit/details untouched. |
| 4 | Gates | PASS | Clean `npm ci`, then exit 0 each: lint, typecheck, test 1272/1272 (run twice, no flakes), test:types 69/69, test:property 5/5, build, api:check, pack:check (publint + attw; node10 ignored), type-coverage 99.58 % / 100 % (128/128), safety (86 commits, no leaks), test:consumers (esm+cjs), docs:check (20 ts blocks in 6 files, 0 failing; TypeDoc notDocumented, warnings as errors), contract-drift (13 pairs, 81 differences, 81 in baseline), commit-roles ×2. Consumer matrix locally: TS_VERSION=6.0, 6 (6.0.3), 7 (7.0.2) all type-check ok, esm+cjs. Full `npm run mutation`: 94.21 % (break 80): error.ts 100, map.ts 95.89, local-check.ts 90.45, lookup-map.ts 98.41, rules.ts 94.22, tracking-map.ts 100, lookup/checks.ts 98.35, omni/checks.ts 99.27, token.ts 92.78. quickstart.md §1 commands = the list above, all exit 0. |
| 5 | Constitution I–VII + Security | PASS | No vendor spec tracked (`git ls-files` no specs-vendor/, no PEM/key/env files); contract-drift prints and baselines field paths only. Whole-tree grep (src comments, docs/, README, test fixtures, etc/): no employer, customer or consumer names, no private-tracker ids, no PEM blocks or JWTs; the 2 UUIDs and 19 long digit strings in the tree are synthetic and match nothing in the maintainer's private notes. Identity canaries: errors.canary + errors.property green. Runtime deps unchanged (undici, zod); typedoc added as devDependency only. No console/stdout in src. Send never retried: REPLAYABLE (request.ts:51) unchanged, send absent. Every call abortable: phase-09 send/cached-token defect fixed (request.ts:116-117) and pinned (cancel.test.ts:163, :175). Drift ids cited in all guide links; every link and anchor in README and guides resolves. README: unofficial disclaimer (line 6), PROD warning (test flag is a real send, validate only side-effect-free). |
| 6 | Test quality | FAIL (minor) | Behaviour-level tests; SC-003 corpus no longer exercises party fields (finding 1); D-OMNI-ENGINE-EXCEPTION named by no test (finding 4). |
| 7 | Lazy code | PASS | digitsOnly one line; scripts flat, no frameworks; `ponytail:` marker on the tsup rename step (tsup.config.ts) names its ceiling. No dead code found in the range. |

## SC-001…SC-011 evidence

| SC | Evidence (command / test) | Result |
|---|---|---|
| SC-001 | README quickstart compiles (docs:check, README.md block 2); live:check covers apiInfo + validate dry run on TEST | PARTIAL: 30-minute claim needs a human with credentials; auditor ran no live call (no credentials, by rule) |
| SC-002 | test/unit/omni-checks.test.ts:259-270 cross-checks every `check: automatic` drift entry has pass + fail cases | PASS |
| SC-003 | test/unit/local-check.test.ts:79 over test/helpers/fixtures/accepted-documents.ts with fixtures/rules.ts | PASS, weakened: party-field rules (9303, 9304, 9416–9418) no longer reach the wrapped documents (finding 1) |
| SC-004 | errors.canary.test.ts, errors.property.test.ts, token/validate/lookup/transport tests | PASS; `param` path, problem-details `errors` keys and `traceId` exposed by design (contracts/errors.md) |
| SC-005 | test/integration/cancel.test.ts (stalled mTLS server, 100 ms from abort) | PASS locally ×2; not yet observed on CI runners |
| SC-006 | test/unit/token.test.ts, test/integration/transport.test.ts (100 concurrent → 1 token request) | PASS |
| SC-007 | test/integration/send.test.ts (401, timeout, reset, abort, 5xx → 1 request) | PASS |
| SC-008 | `npm run mutation` 94.21 % ≥ break 80; every module ≥ 90 % | PASS |
| SC-009 | `npm run safety` 86 commits, no leaks; manual tree grep clean | PASS |
| SC-010 | test:types 69/69; api:check; pack:check (attw esm+cjs); consumers TS 6.0/6/7 esm+cjs; type-coverage public 100 % (128/128) | PASS |
| SC-011 | docs:check: 20 ts blocks / 6 files compile; TypeDoc `notDocumented` + `treatWarningsAsErrors` for every export kind; doc-examples.test.ts red/green fixtures | PASS (Property kind excluded, see judged items) |

findings:
- test/helpers/fixtures/rules.ts:145-146,178-182: medium. Corpus rule paths are flat (`Document.Invoice.AccountingCustomerParty.PartyName[].Name`, `Document.Letter.ReceiverParty.PostalAddress.PostalZone`) while the accepted documents are now wrapped in `party`; the rules find no value, so SC-003 passes vacuously for party fields. Recorded server behaviour has a `Party` segment in rule paths (e.g. `Document.Invoice.BuyerCustomerParty.Party.PartyIdentification[].Id.SchemeId`), which the existing PascalCase→camelCase mapping turns into the wrapped JSON path; no src change needed. fix: insert `.Party` into those rule paths and assert in local-check.test.ts that each party rule resolves a present value on at least one accepted document (so the corpus cannot go vacuous again). owner: test-writer.
- docs/drift.md: low. D-01 follow-up answered (rule paths include `Party`) but not recorded. fix: one line under D-RULES-* noting the `Party` segment and that localCheck relies on it. owner: implementer.
- src/errors/error.ts:79,116 (and StralforsErrorInit, isStralforsError narrowing, PemSource.path): low (docs). 25 SDK-owned fields (`field`, `actionId`, `retryAfterMs`, `paths`, `fields`, `outcome`, `traceId` on the init type) have inline TSDoc inside type literals that TypeDoc does not pick up, so the reference shows them undocumented. fix: document them where TypeDoc reads them (named interface members) or add `Property` to requiredToBeDocumented scoped to non-vendor files; vendor fields may stay excluded. owner: implementer.
- test/unit/errors.map.test.ts:35, test/integration/validate.test.ts: low. serverFault handling cites D-OMNI-FAULT-PARAMS only; FR-040 asks the tests to name the drift entry, here D-OMNI-ENGINE-EXCEPTION. fix: add the id to the serverFault test titles. owner: test-writer.
- docs/guides/logging-and-tracing.md:24: low (docs). "safe to log as they are" contradicts the later note that `attachments` holds file names, which can carry personal data. fix: "safe to log except `attachments` (file names)". owner: implementer.
- docs/diagrams/{architecture,send-sequence,phase-workflow}.html: low. Archify views unchanged since 089fdf2 (phase 01); lookup-lifecycle 233f195, tracking-outcome b0d70e7. fix: T121. owner: ADR writer.

Judged items:
- VERSION injection: correct. tsup `define` reads package.json at build; both builds export it (consumers print it); src run falls back to `0.0.0-dev`. version.test.ts can't catch a hard-coded literal while package.json is 0.0.0. It becomes a real guard after `changeset version` (0.1.0). Release step: run `npm test` after `changeset version`.
- TypeDoc Property exclusion (532 undocumented properties: omni 368, lookup 44, rules 38, tracking 29, constants 27, errors 25, credentials 1): acceptable against FR-030/SC-011 for vendor document fields (FR-030 requires TSDoc per operation; every operation, function, type and constant export is documented and enforced). Not acceptable for SDK-owned error fields: finding 3.
- live:check (FR-033): never calls `send`; validate goes through the SDK's dry-run route with a throw-away consignment id; environment hard-wired to `test`; credentials file and PEM paths must be absolute and outside the repo (exit 2 otherwise); prints shapes, counts and error kinds only. Not executed by the auditor.
- contract-drift baseline (81 entries): all `-` (SDK-only) lines from the shared DocumentHeader (37 invoice, 44 letter): the invoice header type also accepts letter metadata and vice versa. No `+` (missing vendor field) or `~` (retyped) entries. Acceptable; a split header type would remove it, not needed for 0.1.0.
- SC-004 positions by design: the server's fault `param` path, problem-details `errors` keys and `traceId` are kept enumerable (contracts/errors.md). Identity text is stripped from criteria and raw fields stay non-enumerable. Residual risk: a server that puts an id into a path or key. Accept for 0.1.0.
- Single-word status (FR-022, Story 6 #7): tracking-map.ts:48 keeps any `[A-Za-z]{1,64}` status, so a one-word free-text status (a surname, say) passes through `trackedDocument`. This matches the spec as written. Tightening to known names only is a spec change: user decision.
- CI: `gh run list` returns `[]`; the branch is not on the remote. ci.yml (consumer matrix Node 24/latest × TS 6.0/6/7) and nightly.yml have never run on GitHub. The TS matrix was run locally on Node 24 only. Push and open a PR before release: user decision.
- Prior carry-overs still open, all low: request.ts not in the Stryker mutate set (phase 05: 77 %), setCredentials `operation` label (phase 03/04), data-model ExtendedLookupResult (phase 07). None blocks release.

deductions: -5 CI never run on GitHub (Node latest, SC-005 timing on runners unobserved) · -4 SC-003 vacuous for party fields · -3 SC-001 and live:check unverified with real credentials · -3 VERSION pin green before the fix · -2 TypeDoc misses SDK-owned error field docs.

## Disputes

### D-01 party wrapper (T113a) — AGREE

Evidence (gitignored specs-vendor/apiomni__production_.json and specs-vendor/apiomni.json, components.schemas, read with python3 -I):
- Invoice.accountingSupplierParty, accountingCustomerParty, taxRepresentativeParty -> PartyItem = {party: Party}.
- Invoice.buyerCustomerParty -> BuyerCustomerParty = {party: Party}.
- Invoice.sellerSupplierParty -> SellerSupplierParty = {party: Party, accountingContact: Contact}; accountingContact sits beside `party`, not inside it.
- Invoice.payeeParty -> PayeeParty: flat (partyIdentification, partyName[], postalAddress, partyTaxScheme, partyLegalEntity, contact).
- Letter.receiverParty -> ReceiverParty = {party: Party}; Letter.senderParty -> SenderParty = {party: Party}.
- src/types/omni.ts:423-428,448-449 type all of these as flat Party (sellerSupplierParty as `Party & {accountingContact}`). A send built from SDK types has the wrong shape: an FR-036 defect.

Ruling: the test-writer may change existing expectations in test/types/document.test-d.ts and test/helpers/fixtures/accepted-documents.ts (and any other test that types or builds these parties) to the wrapped shape, under T113a. Conditions:
- shape-only changes: wrap the same fields in `party`; no removed or loosened assertions, no `any` or casts added, same fixture values;
- add a type pin that the flat form of a wrapped party is rejected (`@ts-expect-error`), plus one that `payeeParty` stays flat and `accountingContact` sits beside `party`;
- the vendor-only optional fields (apiInfo description/contact/documentation, template `type.value`, plain lookup start `subCustomers`, read `subCustomerId`) are additions only: new pins, no existing assertion changed;
- test/unit/local-check-audit.test.ts and test/unit/local-check-details.test.ts use synthetic rule trees whose paths (`Document.Invoice.AccountingCustomerParty.*`) match their own flat payloads; they test path walking, not the document type. Leave them unchanged under T113a.

Follow-up (not blocking T113a): confirm whether live rule-tree paths include a `Party` segment (`...AccountingCustomerParty.Party.EndpointId`) or skip it. If they skip it, localCheck on a correctly wrapped document misses findings; then it needs its own task with a test pinning the mapping. owner: test-writer (pin) then implementer.
