# Java Mieux MVP: API design

Status: Draft for review

## Intent

Java Mieux is a personal training assistant. It lets the user create a workout
plan, follow it during a live session, record the work completed, and receive
the next target according to one explicit progression rule.

The first release is intentionally a complete, small training loop rather than
a partial implementation of every planned feature. The backend is the first
deliverable; the Angular UI follows after the REST API is ready.

## Goals

- Keep the useful flow of the current app: choose exercises, create a routine,
  start a workout, move through its sets and rests, record actual results, and
  review a completed session.
- Make progression behavior explicit, deterministic, and unit-testable.
- Keep workout rules in Java domain/application services, not in controllers
  or JPA entities.
- Keep completed session data immutable and independent of later plan edits.
- Publish and maintain an OpenAPI contract.

## MVP scope

- A Java Mieux-owned single-user account, provisioned outside the public API,
  with username/password login.
- A Java Mieux-owned profile containing optional bodyweight in kilograms.
- Read-only exercise search backed by the existing exercise catalog API.
- Create, list, read, and edit workout plans with ordered exercises and sets.
- An explicit progression mode for each exercise in each workout plan:
  `LOAD` or `BODYWEIGHT_REPS`.
- A live session plan endpoint and an atomic completed-session submission.
- Completed session logs and a basic list/detail read API.
- One progression rule:
  - `LOAD`: after every set in an exercise meets its prescribed reps at or above
    its prescribed load, recommend 5 kg more for each set.
  - `BODYWEIGHT_REPS`: after every set meets its prescribed reps, add one rep
    to every set.
  - If any set in an exercise misses its target, keep all that exercise's
    targets unchanged.
- A workload estimate using actual external load for loaded sets and the
  session's bodyweight snapshot for bodyweight sets.

## Out of scope

- Public registration, multiple user accounts, email verification, password
  reset, and refresh tokens.
- Importing legacy workout history or sharing legacy workout/profile tables.
- Detailed analytics dashboards, personal records, estimated 1RM, stall
  detection, and automatic deloads.
- Warm-up suggestions and workout-time estimates. The live session may still
  include the existing simple, user-controlled warm-up timer.
- A backend-persisted in-progress session or cross-device resume.
- Workout deletion, archive/restore, and plan sharing.
- Angular UI implementation details.

## Approaches considered

| Area | Chosen approach | Alternative and trade-off |
|---|---|---|
| Specification scope | Detailed MVP specs plus a short roadmap. This keeps decisions close to the code being learned. | Fully specify builder, analytics, warm-ups, and estimates now; this front-loads decisions for features that may change. |
| Workout persistence | New Java Mieux-owned tables in the existing Postgres database. | Reuse the legacy workout tables; this would couple Java to Django-shaped workout and user relationships. A separate database would add operational setup without a current need. |
| Authentication/profile | Java Mieux owns its account and profile; one account is provisioned during setup. | Reuse legacy identity/profile; this avoids duplicate entry but leaves a runtime dependency on the app Java Mieux may replace. |
| Exercise catalog | Call the existing read-only exercise catalog API and store its slug plus a display-name snapshot in workout plans. | Copy catalog rows into Java Mieux or couple workout tables directly to Django-owned catalog tables; both duplicate or cross ownership boundaries. |
| Progression selection | The user chooses `LOAD` or `BODYWEIGHT_REPS` per planned exercise. | Infer from catalog equipment labels; this can misclassify exercises and cannot represent how the user intends to perform one. |
| Session persistence | The browser keeps an active session locally; the API writes one completed session atomically. | Persist each set on the server; this enables cross-device resume but adds active-session lifecycle and abandonment rules. |

## Data ownership and persistence

- Java Mieux uses the existing Postgres database but owns a dedicated
  `java_mieux` schema.
- Flyway owns migrations in that schema. JPA/Hibernate must validate mappings
  but must not create or alter tables.
- Do not read or write legacy `workout_*`, `auth_user`, or profile tables.
- Exercise definitions remain owned by the exercise catalog service. Java
  Mieux stores the catalog slug and the exercise name as it appeared when the
  workout plan was saved; it does not duplicate the catalog definition.
- All workout and profile data is scoped to the authenticated Java Mieux user,
  even though the MVP has one account. Never accept a user ID from a request
  body to determine ownership.

## API conventions

- Base path: `/api/v1`.
- Java Mieux request and response JSON uses camelCase.
- Use standard HTTP resource semantics and Spring `ProblemDetail` responses
  (`application/problem+json`) for errors.
- Use kilograms for all load and bodyweight fields. Numeric weight values use
  decimal types, not binary floating point.
- Protect all API routes other than token issuance and the health endpoint.
- Document every endpoint, request, response, and error in OpenAPI. Keep the
  documentation available locally during development.
- Do not expose JPA entities as API response types.

## Cross-cutting behavior

- A workout plan has a monotonically increasing `revision`. Every edit and
  every progression update increments it.
- The client obtains a session plan with its revision and submits that revision
  with completion. If the plan changed in between, reject the submission with
  `409 Conflict`; do not log results against stale targets.
- The client generates and persists a UUID idempotency key when a session
  starts. It reuses that key for every retry of the completed submission.
- The client may provide the session completion timestamp so an offline
  submission retains the time the workout finished. Store it as an instant in
  UTC. If omitted, use the server receipt time.
- Keep the progression calculation pure and independently testable. The
  application service coordinates persistence and invokes the domain rule in
  one transaction.

## Implementation sequence

1. Authentication and profile.
2. Exercise lookup and workout plan management.
3. Session-plan retrieval, completion submission, progression, and log reads.
4. OpenAPI review, then Angular UI work.

The specs are not approval to scaffold or implement. Review them as a set and
settle any corrections before beginning the backend.
