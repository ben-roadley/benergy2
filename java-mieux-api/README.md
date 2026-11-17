# Java Mieux API

Spring Boot API for Java Mieux. It stores accounts and profiles in PostgreSQL.

## Database

- The API uses the shared development PostgreSQL database, but owns only the `java_mieux` schema. It does not read or write other schemas or tables.
- Flyway owns migrations in `src/main/resources/db/migration`. Hibernate only validates the mappings (`ddl-auto=validate`) and never creates or alters tables.
- Migration files are named `V<number>__<description>.sql`. A migration that has been applied must not be edited; add a new `V<n+1>` migration instead.
- Flyway clean is disabled. Never reset the schema by dropping volumes.

Required environment variables (set in `.env.dev`, never committed): `SQL_HOST`, `SQL_PORT`, `SQL_DATABASE`, `SQL_USER`, `SQL_PASSWORD`.

## Commands

From the repository root:

```powershell
task jm:up     # start the API against the development database
task jm:logs   # follow API logs
task jm:test   # run the Maven test suite
```

`task jm:test` starts a separate, disposable `java-mieux-test-db` PostgreSQL 17 container and runs the tests against it, even when the API is stopped. The tests never use the development database.

To run one test class:

```powershell
task jm:test -- -Dtest=AccountProfilePersistenceTests
```

To stop the test database (its storage is temporary and is discarded):

```powershell
docker compose --env-file .env.dev --profile test stop java-mieux-test-db
```

Do not use `docker compose down -v` to reset tests; it also removes the shared development volumes.
