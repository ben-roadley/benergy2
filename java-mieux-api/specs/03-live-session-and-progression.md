# Spec: Live session, logs, and progression

Status: Draft for review

## Goal

Provide the next workout prescription, accept a completed live session
atomically, record an immutable log, and apply the one MVP progression rule.

## Live-session flow

1. The client requests the plan for the next session.
2. It shows the current warm-up phase (a user-controlled timer only; no
   generated warm-up suggestions in the MVP).
3. It presents each exercise and set in plan order.
4. The user records actual reps and, for loaded sets, the actual resistance in
   kg. Between sets the client runs the plan's rest countdown, which can be
   skipped.
5. On completion, the client submits all set results in one request.
6. The API writes the completed log and applies progression in one transaction.
7. The client shows the completed results and the next targets.

The client saves the in-progress plan, phase, set results, timer state,
bodyweight snapshot, completion timestamp, and idempotency key in local browser
storage. It can resume on the same browser/device. The API does not persist
partial sets or offer cross-device resume. Completed submissions are retained
locally and retried if the API is unavailable; the same idempotency key is used
for every retry.

## `GET /api/v1/workouts/{workoutId}/session-plan`

Requires authentication. Returns the current plan targets plus the revision
that must be supplied at completion.

Success: `200 OK`

```json
{
  "workoutId": 12,
  "workoutName": "Full body A",
  "planRevision": 4,
  "bodyWeightKgSnapshot": 75.0,
  "exercises": [
    {
      "workoutExerciseId": 31,
      "order": 1,
      "exerciseSlug": "barbell-squat",
      "exerciseName": "Barbell Squat",
      "progressionMode": "LOAD",
      "restSeconds": 90,
      "sets": [
        {
          "workoutSetId": 81,
          "order": 1,
          "targetReps": 5,
          "targetLoadKg": 80.0
        }
      ]
    }
  ]
}
```

Rules:

- `bodyWeightKgSnapshot` is the current profile value, or `null` if unset.
- This endpoint is read-only. It does not create an active server-side session.
- Missing workout or a workout belonging to another user returns `404 Not Found`.
- A plan with no exercises or sets cannot be started.

## `POST /api/v1/workouts/{workoutId}/sessions`

Requires authentication and an `Idempotency-Key` header containing a UUID.
Creates one completed session and updates the plan's targets atomically.

Request:

```json
{
  "planRevision": 4,
  "completedAt": "2026-11-16T19:45:00Z",
  "bodyWeightKgSnapshot": 75.0,
  "sets": [
    {
      "workoutSetId": 81,
      "actualReps": 5,
      "actualLoadKg": 80.0
    }
  ]
}
```

`completedAt` is an ISO-8601 timestamp with an offset. It is optional; when
absent, the API uses the server receipt time. The bodyweight snapshot must be
the value returned by the session-plan request and retained by the client for
that session. It may be `null`. Because the API does not persist an active
session, it cannot independently verify which snapshot was returned earlier;
it validates the submitted value and stores it with the log. This value affects
only the authenticated user's approximate workload estimate, not progression
or data ownership.

The client does not submit target reps or target loads. The API reads those
from the current plan after checking `planRevision`, preventing a client from
changing the target used by the progression rule.

Validation:

- The `planRevision` must equal the current plan revision. Otherwise return
  `409 Conflict` and do not write a log or change targets.
- Exactly one result is required for every planned set. Duplicate, missing, or
  unknown `workoutSetId` values are rejected.
- `actualReps` is an integer greater than or equal to zero. Zero represents a
  prescribed set that was not completed; do not omit it.
- For a `LOAD` set, `actualLoadKg` is required and non-negative.
- For a `BODYWEIGHT_REPS` set, `actualLoadKg` must be omitted or null.
- A non-null bodyweight snapshot must be positive and expressed in kg.
- Validate the entire submission before writing any rows or updating targets.

Success: `201 Created` with the completed session, set log, workload estimate,
and per-exercise progression result.

Example response:

```json
{
  "id": 204,
  "workoutId": 12,
  "completedAt": "2026-11-16T19:45:00Z",
  "bodyWeightKgSnapshot": 75.0,
  "sets": [
    {
      "workoutSetId": 81,
      "targetReps": 5,
      "targetLoadKg": 80.0,
      "actualReps": 5,
      "actualLoadKg": 80.0
    }
  ],
  "workloadEstimate": {
    "loadedVolumeKgReps": 400.0,
    "bodyweightVolumeKgReps": null,
    "totalVolumeKgReps": 400.0,
    "volumeComplete": true
  },
  "progression": [
    {
      "workoutExerciseId": 31,
      "outcome": "PROGRESSED",
      "reason": "All sets met their targets.",
      "nextSets": [
        {"workoutSetId": 81, "targetReps": 5, "targetLoadKg": 85.0}
      ]
    }
  ]
}
```

Idempotency:

- The idempotency key is unique per user.
- Repeating the same key with the same request returns the already-created
  session without adding duplicate logs or applying progression again.
- Reusing a key with a different request returns `409 Conflict`.
- Persist the idempotency record and completed session in the same transaction.

## Progression rules

Progression is evaluated independently per workout exercise after a complete
session is validated.

### Successful set and exercise

- A set is successful when `actualReps >= targetReps`.
- For `LOAD`, it must also have `actualLoadKg >= targetLoadKg`.
- An exercise progresses only when all of its sets are successful.
- Extra reps do not change the increment amount.
- If any set fails, repeat every target for that exercise next time; do not
  partially progress the successful sets.

### `LOAD`

For a successful loaded exercise, the next target for each set is
`actualLoadKg + 5 kg`. The 5 kg increment is global app configuration and is
not user-editable in the MVP. If the exercise is unsuccessful, preserve all
current target reps and loads.

### `BODYWEIGHT_REPS`

For a successful bodyweight exercise, add exactly one to every set's current
`targetReps`. Do not use profile bodyweight in the progression decision. If
the exercise is unsuccessful, preserve all current target reps.

### Atomic update

In the same database transaction:

1. Copy the session plan's target reps/load into immutable session-set log
   rows.
2. Store actual reps/load and the bodyweight snapshot.
3. Calculate the outcome for each exercise.
4. Apply successful next targets to the workout plan.
5. Increment the plan revision if any targets changed.
6. Store the idempotency key and completed session.

If any step fails, roll back the entire operation.

The response includes each exercise's outcome (`PROGRESSED` or `REPEATED`), a
short explanation, and the next set targets. Example explanation:
“All sets met their targets; the next load increases by 5 kg.”

## Workload estimate

For each completed set:

- `LOAD`: `actualLoadKg * actualReps`.
- `BODYWEIGHT_REPS`: `bodyWeightKgSnapshot * actualReps`, when the snapshot is
  present.

This is an approximate `kg-reps` workload estimate, not mechanical work or a
comparable strength score. It uses the full bodyweight for bodyweight
movements, so it may overstate or understate effective resistance depending on
the exercise.

Return:

- `loadedVolumeKgReps`: sum for loaded sets.
- `bodyweightVolumeKgReps`: sum for bodyweight sets, or `null` if profile
  weight was not set at session start.
- `totalVolumeKgReps`: sum when all set volumes are available; otherwise
  `null`.
- `volumeComplete`: false when the bodyweight component is unavailable.

Missing bodyweight does not block the session or progression and must never be
silently treated as zero. The MVP does not calculate estimated 1RM.

## Completed session reads

### `GET /api/v1/workouts/{workoutId}/sessions?limit={n}&before={cursor}`

Returns completed sessions for this workout, newest first. `limit` defaults
to 20 and is capped at 100. The optional cursor is an opaque cursor returned by
the previous page. Each summary includes session ID, completion time, exercise
count, and workload estimate completeness.

### `GET /api/v1/sessions/{sessionId}`

Returns one completed session, including the exercise/set order, exercise
name snapshots, target reps/load, actual reps/load, bodyweight snapshot, and
progression outcome. A session owned by another user returns `404 Not Found`.

These are workout-log endpoints, not analytics. Trend graphs and aggregate
reports are deferred.

## Error behavior

- `401 Unauthorized`: missing, invalid, or expired token.
- `404 Not Found`: plan/session does not exist for the authenticated user.
- `409 Conflict`: stale plan revision or idempotency-key reuse with a
  different request.
- `400 Bad Request`: invalid timestamp or malformed request.
- `422 Unprocessable Content`: set/result validation failures.
- `500 Internal Server Error`: unexpected failure; never return a
  success-shaped response after a failed transaction.

All errors use the API's standard `ProblemDetail` response.

## Acceptance criteria and progression examples

- A first session uses the targets stored in the workout plan.
- Three loaded sets prescribed at 5 reps and 80 kg, all completed at 5 or more
  reps and at 80 kg or more, produce 5 kg more than each set's actual load as
  the next target.
- If one loaded set is below its rep or load target, all target values for
  that exercise remain unchanged.
- Three bodyweight sets prescribed at 10 reps, all completed at 10 or more,
  produce targets of 11 reps for all three sets.
- If one bodyweight set is below target, all target reps for that exercise
  remain unchanged.
- A bodyweight session with no profile weight is saved and progresses by reps;
  its bodyweight volume is null/incomplete, not zero.
- Retrying a completed submission with the same key creates exactly one
  session and applies progression exactly once.
- A stale plan revision, invalid set list, or database failure writes no
  partial log and applies no progression.
- Logs remain unchanged after later plan target edits.

## Tests

- Pure unit tests for each progression mode, the all-sets success rule,
  partial failure, actual load below/above target, and workload estimates with
  and without a bodyweight snapshot.
- Service tests proving log creation and progression update are atomic.
- Controller tests for session-plan, completed-session success, invalid
  payloads, stale revision, idempotent replay, key conflict, ownership, and log
  reads.
- Postgres integration tests for immutable target snapshots and unique
  idempotency keys.
- No test should need the Angular app or a real exercise catalog service to
  exercise the progression domain logic.

## Out of scope

Backend-persisted active sessions, cross-device resume, per-set incremental
uploads, automatic deloads/stall detection, progression schemes other than the
two exercise modes above, PRs/estimated 1RM, and analytics dashboards.
