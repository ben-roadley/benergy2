# Spec: Exercise lookup and workout plans

Status: Draft for review

## Goal

Let the authenticated user choose exercises from the existing catalog and
create or edit an ordered workout plan that can be used to start a live
session.

## Exercise catalog

Java Mieux does not own exercise definitions. It calls the existing
exercise-catalog API over HTTP using a base URL supplied by configuration.

### `GET /api/v1/exercises?query={text}`

Requires authentication. Returns exercise summaries from the catalog, filtered
case-insensitively by name or slug. An empty or omitted query returns all
summaries; the current catalog is small enough for this MVP not to require
pagination.

Success: `200 OK`

```json
{
  "items": [
    {
      "slug": "barbell-squat",
      "name": "Barbell Squat",
      "category": "strength",
      "equipment": "barbell",
      "level": "intermediate",
      "primaryMuscles": ["quadriceps"],
      "image": null
    }
  ]
}
```

Rules:

- Treat catalog slugs as case-sensitive external identifiers.
- Map the catalog API's response into Java Mieux camelCase DTOs.
- Do not persist a duplicate exercise-definition row.
- A workout exercise stores the catalog slug and the display name returned
  when the plan is saved. Session logs use that name snapshot.
- If the catalog API is unavailable, return `503 Service Unavailable` with a
  problem detail. Do not silently return an empty list.
- If the catalog reports an unknown slug during plan creation/update, reject
  the request with `422 Unprocessable Content`.

## Workout plan model

A workout plan has:

- A generated numeric `id`.
- A non-empty `name` and optional `description`.
- A `revision`, starting at 1.
- An ordered list of workout exercises.
- `hasCompletedSessions` and `structureEditable` response fields.

Each workout exercise is one occurrence in the plan and has:

- A generated `id` and `order` (array order is canonical).
- `exerciseSlug` and `exerciseName` snapshot.
- `progressionMode`: `LOAD` or `BODYWEIGHT_REPS`, selected by the user for
  this occurrence. Do not infer this from catalog equipment.
- `restSeconds`, an integer from 0 to 300, applied after each set except the
  final set in the workout.
- One or more ordered sets.

Each set has:

- A generated `id` and `order`.
- `targetReps`, a positive integer.
- `targetLoadKg` for `LOAD`; this must be positive.
- `targetLoadKg: null` for `BODYWEIGHT_REPS`.

The global loaded progression increment is 5 kg for every `LOAD` exercise. It
is app configuration, not a per-exercise field in the API or UI.

## Endpoints

### `GET /api/v1/workouts`

Returns the user's plans, ordered by name. Each list item includes `id`, `name`,
`description`, `exerciseCount`, `hasCompletedSessions`, and
`structureEditable`.

### `POST /api/v1/workouts`

Creates a complete workout plan.

Request:

```json
{
  "name": "Full body A",
  "description": "",
  "exercises": [
    {
      "exerciseSlug": "barbell-squat",
      "progressionMode": "LOAD",
      "restSeconds": 90,
      "sets": [
        {"targetReps": 5, "targetLoadKg": 80.0},
        {"targetReps": 5, "targetLoadKg": 80.0},
        {"targetReps": 5, "targetLoadKg": 80.0}
      ]
    },
    {
      "exerciseSlug": "push-up",
      "progressionMode": "BODYWEIGHT_REPS",
      "restSeconds": 60,
      "sets": [
        {"targetReps": 10, "targetLoadKg": null},
        {"targetReps": 10, "targetLoadKg": null}
      ]
    }
  ]
}
```

Success: `201 Created`, returning the full plan including generated IDs,
`revision`, and editability fields.

### `GET /api/v1/workouts/{workoutId}`

Returns the full plan. A plan owned by another user is indistinguishable from a
missing plan and returns `404 Not Found`.

### `PUT /api/v1/workouts/{workoutId}`

Replaces the full editable plan. The request has the same shape as creation.
Success: `200 OK`; increment `revision` exactly once.

Validation and edit rules:

- The name is required and at most 200 characters.
- At least one exercise and one set per exercise are required.
- `targetReps` must be positive. Sets and exercises retain request order.
- `LOAD` requires a positive `targetLoadKg` for every set.
- `BODYWEIGHT_REPS` requires `targetLoadKg` to be null for every set.
- `restSeconds` must be between 0 and 300 inclusive.
- There must be no duplicate set order or exercise order after canonicalizing
  the request arrays.
- All data is validated before any plan changes are committed.
- Before the first completed session, all plan fields can be edited.
- After a completed session exists, preserve the current user flow: plan name,
  description, exercise list/order, progression modes, rest settings, and set
  structure are locked. Existing set targets (`targetReps` and, for loaded
  sets, `targetLoadKg`) remain editable.
- An attempted structural edit after a completed session returns
  `409 Conflict` and leaves the plan unchanged.
- Editing set targets after a session is allowed; the supplied values become
  the next targets. Completed logs are never rewritten.

No delete endpoint is included in the MVP.

## Persistence invariants

- Every plan and child row is owned by the Java Mieux account.
- Plan writes and child-set replacement are one transaction; failed validation
  or a failed catalog lookup leaves the old plan untouched.
- Use the `java_mieux` schema and Java-owned Flyway migrations. Do not add a
  foreign key to a Django-owned catalog table.
- Keep a stable `workoutExerciseId` and `workoutSetId` for session-plan
  references.

## Acceptance criteria

- An authenticated user can search catalog summaries and create a plan from
  returned slugs.
- A plan can contain loaded and bodyweight exercises, including the same
  catalog exercise in different modes if desired.
- Invalid mode/load combinations, missing sets, unknown slugs, and invalid
  rest values are rejected without partial writes.
- Plan list/detail endpoints only expose the current user's data.
- After the first completed session, structural changes are rejected while
  set-target edits remain possible.
- Existing session logs retain their original target and actual values after
  any later plan edit.

## Tests

- Domain/unit tests for plan validation and the structural-edit rule.
- Controller tests for create/list/read/update, validation errors, ownership,
  and catalog-service failures.
- Repository integration tests against Postgres for plan/exercise/set
  persistence, ordering, and transaction rollback.
- Use a mocked catalog client in unit/controller tests; do not require the
  catalog service for pure plan-rule tests.

## Out of scope

Workout deletion, plan templates/sharing, estimated duration, warm-up
recommendations, equipment-based automatic progression-mode selection, and
analytics queries.
