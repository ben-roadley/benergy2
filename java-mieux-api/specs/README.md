# Java Mieux API specs

These are draft feature contracts for the Java Mieux MVP. Review and approve
them before backend scaffolding or implementation.

## Read order

1. [MVP overview](00-mvp-overview.md)
2. [Authentication and profile](01-authentication-and-profile.md)
3. [Workout plans](02-workout-plans.md)
4. [Live session, logs, and progression](03-live-session-and-progression.md)

The API is developed before the Angular UI. The UI should follow the contracts
in these specs rather than requiring the API to copy the legacy FastAPI routes.
