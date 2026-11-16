# Java Mieux Dev Scaffolding Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the empty Java Mieux API runnable in the development Docker Compose stack, with a tested `/hello` endpoint.

**Architecture:** Use Java 21, Spring Boot 4.0.9, and the Maven Wrapper, matching the existing exercise catalog API. Build a development-only JDK image that bind-mounts source and runs `spring-boot:run`; expose the app on port 8091. Do not add a database dependency until the first persistence feature.

**Tech Stack:** Java 21, Spring Boot 4.0.9, Maven Wrapper 3.3.4 / Maven 3.10.0, Docker Compose, JUnit 5, MockMvc, Task.

**Spec:** `java-mieux-api/specs/00-mvp-overview.md`

## Global Constraints

- Use Java 21 and Spring Boot 4.0.9, matching `exercise-catalog-api`.
- The development API listens on port `8091`.
- The hello response is `{"message":"Hello from the Java Mieux API"}`.
- This task is development-only; do not add `Dockerfile.prod` or production Compose configuration.
- Do not add PostgreSQL, JPA, Flyway, authentication, or workout behavior in this scaffold.
- Keep the API-first workflow; frontend work is out of scope.

## Review Focus

- **Wrapper portability:** Linux container handles the checked-in wrapper's CRLF lines and executable bit; verify by building and starting the image.
- **JDK/build compatibility:** Maven compiles and tests with Java 21 inside the container; verify with `./mvnw -B test`.
- **Compose mount and working directory:** the container sees the bind-mounted project at `/usr/src/java-mieux-api`; verify application startup logs and endpoint response.
- **Port consistency:** Spring listens on 8091 and Compose publishes 8091; verify `http://localhost:8091/hello`.
- **HTTP contract:** `/hello` returns status 200 and the exact `message` JSON field; pin it with the MockMvc test in Task 2.

---

### Task 1: Create the Maven and Docker development skeleton

**Files:**
- Create: `java-mieux-api/pom.xml`
- Create: `java-mieux-api/mvnw`
- Create: `java-mieux-api/mvnw.cmd`
- Create: `java-mieux-api/.mvn/wrapper/maven-wrapper.properties`
- Create: `java-mieux-api/.dockerignore`
- Create: `java-mieux-api/Dockerfile`
- Create: `java-mieux-api/src/main/java/com/benergy/javamieux/JavaMieuxApiApplication.java`
- Create: `java-mieux-api/src/main/resources/application.properties`
- Create: `java-mieux-api/src/test/java/com/benergy/javamieux/JavaMieuxApiApplicationTests.java`
- Modify: `docker-compose.yml`

**Interfaces:**
- Produces: a Boot application named `java-mieux-api`, listening on port `8091`, with Actuator health enabled.
- Produces: a `java-mieux-api` Compose service that runs `./mvnw spring-boot:run` from `/usr/src/java-mieux-api`.

- [ ] **Step 1: Create the Maven project descriptor**

Create `pom.xml` with `org.springframework.boot:spring-boot-starter-parent:4.0.9`, Java 21, and artifact ID `java-mieux-api`. Add WebMVC and Actuator runtime starters, their Boot 4 test starters, and the Spring Boot Maven plugin. Do not add database dependencies yet.

- [ ] **Step 2: Add the Maven Wrapper**

Copy `mvnw`, `mvnw.cmd`, and `.mvn/wrapper/maven-wrapper.properties` from `exercise-catalog-api`. Keep wrapper version `3.3.4` and Maven distribution `3.10.0`; this gives the new app the same repeatable Maven setup without requiring a system Maven installation.

- [ ] **Step 3: Add the Boot application and development properties**

Create `JavaMieuxApiApplication` in package `com.benergy.javamieux` with `@SpringBootApplication` and the standard `main(String[] args)` entry point.

Set these properties in `application.properties`:

```properties
spring.application.name=java-mieux-api
server.port=8091
management.endpoints.web.exposure.include=health,info
```

- [ ] **Step 4: Add a context-load test**

Create `JavaMieuxApiApplicationTests` with a `@SpringBootTest` test named `contextLoads`. It should pass when the application context starts.

- [ ] **Step 5: Create the development Docker image**

Create `Dockerfile` from `eclipse-temurin:21-jdk`, using `/usr/src/java-mieux-api` as the working directory. Copy the Maven wrapper, POM, and `.mvn` metadata before application sources, normalize `mvnw` line endings and make it executable, run `./mvnw -B dependency:go-offline`, copy the project, and use `./mvnw spring-boot:run` as the command.

Create `.dockerignore` excluding `target/`, `.git/`, `.idea/`, and `.vscode/`.

- [ ] **Step 6: Add the development Compose service**

Add `java-mieux-api` to `docker-compose.yml`:

- Build context: `./java-mieux-api`
- Working directory: `/usr/src/java-mieux-api`
- Command: `./mvnw spring-boot:run`
- Bind mount: `./java-mieux-api/:/usr/src/java-mieux-api/`
- Maven cache: `maven_cache:/root/.m2`
- Port mapping: `8091:8091`

Do not add a database dependency or `depends_on: db` until the API needs persistence.

- [ ] **Step 7: Validate the container build and context**

Run:

```powershell
docker compose config
docker compose build java-mieux-api
docker compose run --rm java-mieux-api ./mvnw -B test
```

Expected: Compose configuration is valid, the image builds, and the context-load test passes.

- [ ] **Step 8: Start the API and check health**

Run:

```powershell
docker compose up -d java-mieux-api
Invoke-RestMethod http://localhost:8091/actuator/health
```

Expected: the response reports `status` as `UP`. Check startup output with `docker compose logs java-mieux-api` if it does not.

### Task 2: Add the hello endpoint using TDD

**Files:**
- Create: `java-mieux-api/src/main/java/com/benergy/javamieux/HelloController.java`
- Create: `java-mieux-api/src/test/java/com/benergy/javamieux/HelloControllerTests.java`

**Interfaces:**
- Consumes: `JavaMieuxApiApplication` and the WebMVC test dependency from Task 1.
- Produces: `GET /hello`, returning JSON with `message` equal to `Hello from the Java Mieux API`.

- [ ] **Step 1: Add an empty controller shell**

Create `HelloController` with `@RestController` and no handler methods yet, so the web-slice test can compile and return 404.

- [ ] **Step 2: Write the failing MVC test**

Create `HelloControllerTests` using `@WebMvcTest(HelloController.class)` and `MockMvc`. Add `helloReturnsGreeting`, which performs `GET /hello` and asserts:

- HTTP status is 200.
- JSON path `$.message` equals `Hello from the Java Mieux API`.

- [ ] **Step 3: Run the test and confirm it fails for the missing route**

Run:

```powershell
docker compose exec java-mieux-api ./mvnw -B test
```

Expected: `helloReturnsGreeting` fails because `/hello` is not mapped yet.

- [ ] **Step 4: Implement the endpoint**

Add `@GetMapping("/hello")` and a method with signature `Map<String, String> hello()`. Return `Map.of("message", "Hello from the Java Mieux API")`.

- [ ] **Step 5: Run the test and confirm it passes**

Run:

```powershell
docker compose exec java-mieux-api ./mvnw -B test
```

Expected: the context-load test and `helloReturnsGreeting` pass.

- [ ] **Step 6: Verify the running endpoint**

Run:

```powershell
Invoke-RestMethod http://localhost:8091/hello
```

Expected: the returned object's `message` property is `Hello from the Java Mieux API`.

### Task 3: Add project Task commands and finish the dev smoke test

**Files:**
- Modify: `Taskfile.yml`

**Interfaces:**
- Consumes: the Compose service named `java-mieux-api`.
- Produces: `task jm:up`, `task jm:test`, `task jm:shell`, and `task jm:logs`.

- [ ] **Step 1: Add Java Mieux tasks**

Follow the existing `c:*` task pattern:

- `jm:up`: `docker compose up -d --build java-mieux-api`
- `jm:test`: run `./mvnw -B test` inside the running `java-mieux-api` container and forward `CLI_ARGS`
- `jm:shell`: open a shell in that container
- `jm:logs`: follow logs for that container

Add the four commands to the default Task help output.

- [ ] **Step 2: Verify the Task commands**

Run:

```powershell
task jm:up
task jm:test
Invoke-RestMethod http://localhost:8091/hello
task jm:logs
```

Expected: tests pass, the endpoint returns the exact greeting, and the logs show Spring Boot started. Stop the log stream with Ctrl+C, then stop the service with `docker compose stop java-mieux-api` when finished.

## Completion boundary

At this point Java Mieux is a development-only Spring Boot service with a tested hello endpoint. Do not add production images, a database connection, migrations, authentication, workout endpoints, or Angular files until the next feature plan.
