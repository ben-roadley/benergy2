# Spec: Authentication and profile

Status: Draft for review

## Goal

Give Java Mieux its own user identity and optional bodyweight setting without
depending on legacy authentication or profile tables.

## User provisioning

- The MVP has one user and no public registration endpoint.
- Provide a one-time developer/operator bootstrap command that creates the
  initial account only when no account exists.
- Prompt for the username and password interactively; do not put credentials in
  source control, command-line arguments, logs, or a checked-in seed file.
- The bootstrap command refuses to overwrite an existing account.
- Hash passwords with Spring Security's `PasswordEncoder` using BCrypt. Never
  persist or log a plain-text password.
- Store the account in the Java Mieux-owned schema. Keep user ownership fields
  on profile, plan, and session records so that multi-user support can be added
  later without using legacy IDs.

## Authentication

### `POST /api/v1/auth/token`

Accept JSON credentials and issue a bearer access token.

Request:

```json
{
  "username": "ben",
  "password": "provided-at-login"
}
```

Success: `200 OK`

```json
{
  "accessToken": "<signed-token>",
  "tokenType": "Bearer",
  "expiresAt": "2026-11-16T20:45:00Z"
}
```

Rules:

- Invalid username or password returns `401 Unauthorized` with a generic
  message; do not disclose which field was incorrect.
- The access token is a signed JWT with the Java Mieux user ID as its subject.
- Use a 30-minute access-token lifetime. The signing key is supplied through
  deployment configuration, never committed to the repository.
- No refresh-token endpoint or server-side logout endpoint is required in the
  MVP. The client logs out by deleting its token.

### `GET /api/v1/auth/me`

Requires a valid bearer token.

Success: `200 OK`

```json
{
  "id": 1,
  "username": "ben"
}
```

An invalid or expired token returns `401 Unauthorized`.

## Profile

The profile exists when the bootstrap account is created. Its bodyweight is
optional and is not required to create plans or complete sessions.

### `GET /api/v1/profile`

Requires authentication.

Success: `200 OK`

```json
{
  "bodyWeightKg": 75.0,
  "updatedAt": "2026-11-16T20:00:00Z"
}
```

If no bodyweight has been set, `bodyWeightKg` is explicitly `null`.

### `PUT /api/v1/profile`

Replaces the profile's MVP fields. `null` clears the optional bodyweight.

Request:

```json
{
  "bodyWeightKg": 75.0
}
```

Success: `200 OK`, returning the updated profile.

Validation:

- `bodyWeightKg` is either `null` or a positive decimal expressed in kg.
- Store bodyweight to one decimal place.
- Reject negative values and values with more than one decimal place with
  `400 Bad Request` and a field-level problem detail.

## Session interaction

- `GET /api/v1/workouts/{workoutId}/session-plan` returns the profile bodyweight
  as `bodyWeightKgSnapshot`.
- The client stores that value with the locally persisted active session and
  submits the same snapshot at completion.
- The completed log uses the snapshot, not a later profile value. If the
  snapshot is `null`, bodyweight-set workload estimates are unavailable; the
  workout and rep-based progression still work.
- Profile weight is used only as an approximate bodyweight workload input. It
  does not affect the bodyweight rep-progression rule.

## Acceptance criteria

- A valid account can be provisioned once; a second bootstrap attempt refuses
  to create or replace an account.
- The stored password is a BCrypt hash and never appears in API responses or
  logs.
- Valid credentials produce a usable bearer token; invalid credentials produce
  a generic 401 response.
- Protected routes reject missing, malformed, and expired tokens.
- Profile GET returns `null` when unset; profile PUT can set and clear the
  value.
- A missing profile weight does not prevent workout creation, session
  completion, or bodyweight progression.

## Tests

- Unit tests for password hashing/verification, token subject and expiry
  handling, and profile validation.
- Controller tests for login success/failure, `/auth/me` authorization, profile
  read/update/clear, and invalid weight values.
- A bootstrap test verifies that provisioning is refused when a user already
  exists.
- Do not test by using a real password or token committed to the repository.

## Out of scope

Public registration, multiple-user administration, email verification,
password reset, refresh tokens, and importing legacy profile values.
