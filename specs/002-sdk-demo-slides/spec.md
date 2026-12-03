# Feature Specification: SDK Demo Slides

**Feature Branch**: `002-sdk-demo-slides`

**Created**: 2026-12-03

**Status**: Implemented

**Input**: User description: "I want to use Marp and to create short presentation that demos the capabilities of the SDK for the DEV team. The slides should be easily updated on demand so a skill might be needed for claude where we can use skillsmith or we can just do python typescript or other tools to create it. The slides might run on GitHub pages. I am ok with moving the repo to public if needed. Marp is not must have and Slidev could be used as well or other programatic tool"

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Present the SDK to the development team (Priority: P1)

A maintainer opens the deck and walks the development team through what the SDK does in a short
session: what problem it solves, how a client is created, how documents are validated and sent,
how lookup and tracking work, how errors are reported, and what safety guarantees it gives. Each
capability slide shows a short code example and the result a developer would see.

**Why this priority**: The deck is the deliverable. Without it nothing else in this feature has
value.

**Independent Test**: Build the deck from the repository, open it in a browser, and step through
every slide from start to end with keyboard navigation; every planned topic appears and every code
example is readable at presentation size.

**Acceptance Scenarios**:

1. **Given** a fresh checkout of the repository, **When** the maintainer runs the single documented
   build command, **Then** a deck is produced that opens in a current browser without a network
   connection to any vendor API.
2. **Given** the built deck, **When** the presenter steps through it, **Then** it covers each
   capability area listed in FR-003, in a logical order, within the slide budget of FR-004.
3. **Given** a capability slide with a code example, **When** the deck is built, **Then** the
   example matches the current public API of the SDK (it would compile against the published
   types).

---

### User Story 2 - Update the deck on demand (Priority: P2)

After the SDK changes (a new operation, a renamed option, a new error kind), the maintainer asks
for the deck to be refreshed. The update can be done either by editing the slide source by hand or
by asking the coding assistant to run a repeatable update procedure that reads the current state of
the SDK and proposes slide changes. The maintainer reviews the change like any other change to the
repository.

**Why this priority**: The user stated that easy, on-demand updates are a core need; a deck that
goes stale after the next release loses its value.

**Independent Test**: Make a synthetic change to a documented capability (for example rename an
option in a scratch branch), run the update procedure, and confirm the deck either updates the
affected slide or the build reports which slide is out of date.

**Acceptance Scenarios**:

1. **Given** the slide source, **When** a maintainer edits one slide's text, **Then** rebuilding
   reflects the edit and no other slide changes.
2. **Given** the coding assistant and the documented update procedure, **When** the maintainer asks
   it to refresh the deck, **Then** it produces a reviewable change limited to the slide source and
   reports which capability slides it changed and why.
3. **Given** a code example on a slide that no longer matches the public API, **When** the deck is
   checked, **Then** the check fails and names the slide.

---

### User Story 3 - Share the deck by link (Priority: P3)

The maintainer shares one web address with the team so people can open the deck before, during and
after the session without installing anything. The published deck is rebuilt automatically when
the slide source on the main branch changes.

**Why this priority**: Useful for reach and for later reference, but the presentation can happen
from a locally built deck without it.

**Independent Test**: Merge a slide change to the main branch and confirm the shared address shows
the new content without manual steps.

**Acceptance Scenarios**:

1. **Given** a merged change to the slide source, **When** the publishing run finishes, **Then**
   the shared address serves the updated deck.
2. **Given** a change that does not touch the slide source or the SDK's public API, **When** it is
   merged, **Then** no deck publish is required.
3. **Given** the published deck, **When** opened on a laptop or a phone, **Then** slides are
   readable and navigable.

---

### Edge Cases

- The deck build fails (broken slide source or out-of-date example): the publish keeps the last good
  deck online and the failure is visible in the run result.
- The repository is still private when publishing is first set up: the build still works locally
  and the publishing step is documented as blocked on the visibility decision, not silently skipped.
- A slide needs to show API output: output shown is synthetic and visibly fake, never captured from
  a live call.
- The update procedure finds an SDK capability that has no slide: it reports the gap rather than
  silently adding slides past the slide budget.
- Long code examples: an example that would not fit on one slide at readable size is flagged by the
  check, not shrunk until unreadable.
- Offline presentation: the locally built deck works without internet access (no remote fonts,
  scripts or images required to render).

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The repository MUST contain the deck as plain-text slide source that can be reviewed
  as a normal text diff.
- **FR-002**: A single documented command MUST build the deck from the slide source into a
  self-contained static output that opens in a current browser.
- **FR-003**: The deck MUST cover these capability areas of the SDK: purpose and positioning
  (unofficial, not affiliated), installation and client creation with credentials, validation
  (automatic checks, offline rule check, server dry run), sending with its outcome model and
  no-retry guarantee, channel lookup, tracking, typed errors and safe error data, observability
  hook, and where to find further documentation.
- **FR-004**: The deck MUST be short: no more than 15 content slides, presentable in about
  15 minutes.
- **FR-005**: Every code example on a slide MUST be checked against the SDK's current public types
  by the same kind of check that already guards documentation examples; a mismatch MUST fail the
  check and name the deck file and line.
- **FR-006**: All data on slides (identifiers, credentials, addresses, outputs) MUST be synthetic
  and visibly fake, and the slide source and built deck MUST pass the repository's existing
  public-safety and secret checks.
- **FR-007**: The deck MUST NOT name employers, clients, internal systems or internal consumers of
  the SDK.
- **FR-008**: A documented update procedure MUST let the coding assistant refresh the deck on
  request: read the SDK's current public surface and guides, compare them with the slides, edit
  only the slide source, and report each changed slide and any capability without a slide.
- **FR-009**: A maintainer MUST be able to update the deck by hand without the coding assistant,
  following the same documented procedure.
- **FR-010**: The deck MUST be publishable to a stable shared web address, rebuilt automatically
  when the slide source on the main branch changes.
- **FR-011**: A failed deck build MUST NOT replace the last successfully published deck.
- **FR-012**: The built deck MUST render without network access to any third-party host.
- **FR-013**: The slide source, its build tooling and the published output MUST NOT be included in
  the SDK's published package.
- **FR-014**: The deck build and checks MUST NOT call any vendor API environment.
- **FR-015**: Slides MUST support keyboard navigation and presenter notes, and MUST remain readable
  on a phone-sized screen held in landscape.

### Key Entities

- **Deck**: the ordered set of slides; has a title, a version or date shown on the title slide, and
  a build output.
- **Slide**: one unit of content; has a capability area, a heading, body text, optional code
  example, optional synthetic output and optional presenter notes.
- **Code example**: a snippet on a slide that is checked against the SDK's public types.
- **Update procedure**: the documented, repeatable steps (usable by a person or the coding
  assistant) that align the deck with the current SDK.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A maintainer can build and open the deck from a fresh checkout in under 5 minutes
  using only the documented command.
- **SC-002**: The full deck can be presented in 15 minutes or less.
- **SC-003**: 100% of code examples in the deck pass the public-types check at every merge to the
  main branch.
- **SC-004**: Refreshing the deck after an SDK change takes a maintainer under 15 minutes from
  request to reviewable change.
- **SC-005**: Zero public-safety or secret-scan findings in the slide source and built deck.
- **SC-006**: After a slide change is merged, the shared address shows it within 10 minutes without
  manual steps.
- **SC-007**: In a feedback round after the first session, most team members can name the SDK's
  main capabilities and know where to find its documentation.

## Assumptions

- Audience is the internal development team; content is still written to the repository's public
  standard because the shared address and the repository are expected to be public.
- The presentation tool is a programmatic, text-source slide tool; the user named Marp and Slidev
  as candidates and neither is required. The choice is made during planning.
- Publishing uses the repository's hosting provider's static site feature. Serving it from this
  repository requires the repository to be public (or a paid plan); the user accepted making the
  repository public. Changing visibility is a maintainer action outside this feature and gates
  User Story 3 only.
- Code examples show calls and synthetic results; there is no live demo against a vendor
  environment during the session. A presenter may run the existing local live check separately.
- The update procedure is delivered as a coding-assistant skill stored in the repository alongside
  the existing assistant skills, plus a short written guide for people; a skill-authoring helper
  may be used to write it, but no specific helper is required.
- The deck is in English, like the rest of the repository documentation.
- The deck reuses the content of the existing README and guides rather than introducing new
  claims about API behaviour.
