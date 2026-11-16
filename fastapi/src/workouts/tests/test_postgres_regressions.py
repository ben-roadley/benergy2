import os
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path
from uuid import uuid4

import pytest
from sqlmodel import Session, SQLModel, create_engine, select

from src.catalog.models import CatalogExercisedefinition
from src.users.models import AuthUser, UsersUserprofile
from src.users.services import get_user
from src.workouts.models import (
    WorkoutWorkout,
    WorkoutWorkoutlog,
    WorkoutWorkoutlogentry,
    WorkoutExercise,
    WorkoutSetofreps,
)
from src.workouts.schemas import WorkoutPutPayload, WorkoutResultItem
from src.workouts.services import create_workout_with_exercises, workout_log_create

pytestmark = pytest.mark.skipif(
    not os.environ.get("TEST_DATABASE_URL"),
    reason="Set TEST_DATABASE_URL to run isolated PostgreSQL regression tests.",
)


@pytest.fixture
def database():
    url = os.environ["TEST_DATABASE_URL"]
    schema = f"regression_{uuid4().hex}"
    admin = create_engine(url)
    with admin.begin() as connection:
        connection.exec_driver_sql(f'CREATE SCHEMA "{schema}"')
    engine = create_engine(url, connect_args={"options": f"-csearch_path={schema}"})
    try:
        SQLModel.metadata.create_all(engine)
        with Session(engine) as session:
            user = AuthUser(
                username="regression-user",
                password="unused",
                email="regression@example.com",
                first_name="",
                last_name="",
                is_active=True,
                is_staff=False,
                is_superuser=False,
                date_joined=datetime.now(timezone.utc),
            )
            session.add(user)
            session.flush()
            workout = WorkoutWorkout(
                user_id=user.id,
                name="Regression",
                description="",
                updated_at=datetime.now(timezone.utc),
            )
            session.add(workout)
            session.flush()
            ids = user.id, workout.id
            session.commit()
        yield engine, *ids
    finally:
        engine.dispose()
        with admin.begin() as connection:
            connection.exec_driver_sql(f'DROP SCHEMA "{schema}" CASCADE')
        admin.dispose()


def test_submission_migration_is_repeatable_and_preserves_old_logs(database):
    engine, user_id, workout_id = database
    with Session(engine) as session:
        log = workout_log_create(user_id, workout_id, [], session)
        log_id = log.id
    with engine.begin() as connection:
        connection.exec_driver_sql(
            "ALTER TABLE workout_workoutlog DROP COLUMN submission_id CASCADE"
        )
        migration = (
            Path(__file__).parents[3] / "sql" / "001_workout_submission_id.sql"
        ).read_text()
        connection.exec_driver_sql(migration)
        connection.exec_driver_sql(migration)
    with Session(engine) as session:
        assert session.get(WorkoutWorkoutlog, log_id).submission_id is None


def test_concurrent_retries_create_one_log_and_keep_original_completion_time(database):
    engine, user_id, workout_id = database
    submission_id = uuid4()
    completed_at = datetime(2026, 11, 9, 12, 0, tzinfo=timezone.utc)
    with Session(engine) as session:
        session.add(
            CatalogExercisedefinition(
                slug="regression-pushup",
                name="Pushup",
                category="strength",
                level="beginner",
                primary_muscles=["chest"],
                secondary_muscles=[],
                instructions=[],
                images=[],
            )
        )
        session.flush()
        exercise = WorkoutExercise(
            workout_id=workout_id,
            order=1,
            exercise_definition_id="regression-pushup",
            rest_time_after=60,
        )
        session.add(exercise)
        session.flush()
        target = WorkoutSetofreps(exercise_id=exercise.id, order=1, nb_reps=10)
        session.add(target)
        session.commit()
        target_id = target.id
    results = [
        WorkoutResultItem(set_of_reps=target_id, nb_reps_target=10, nb_reps_actual=15)
    ]

    def submit():
        with Session(engine) as session:
            return workout_log_create(
                user_id,
                workout_id,
                results,
                session,
                submission_id=submission_id,
                completed_at=completed_at,
            ).id

    with ThreadPoolExecutor(max_workers=2) as executor:
        ids = list(executor.map(lambda _: submit(), range(2)))
    assert ids[0] == ids[1]
    with Session(engine) as session:
        logs = session.exec(select(WorkoutWorkoutlog)).all()
        assert len(logs) == 1
        assert logs[0].completed_at == completed_at
        assert len(session.exec(select(WorkoutWorkoutlogentry)).all()) == 1
        assert session.get(WorkoutSetofreps, target_id).nb_reps == 15


def test_null_description_can_be_saved_to_postgres(database):
    engine, user_id, _ = database
    with Session(engine) as session:
        session.add(
            CatalogExercisedefinition(
                slug="regression-pushup",
                name="Pushup",
                category="strength",
                level="beginner",
                primary_muscles=["chest"],
                secondary_muscles=[],
                instructions=[],
                images=[],
            )
        )
        session.commit()
        payload = WorkoutPutPayload(
            name="No description",
            description=None,
            exercises=[
                {
                    "exercise_definition_slug": "regression-pushup",
                    "sets_of_reps": [{"nb_reps": 8}],
                }
            ],
        )
        result = create_workout_with_exercises(
            session,
            user_id,
            {"name": payload.name, "description": payload.description},
            [exercise.model_dump() for exercise in payload.exercises],
        )
        assert result.description == ""


def test_display_name_survives_fresh_user_lookup(database):
    engine, user_id, _ = database
    with Session(engine) as session:
        session.add(
            UsersUserprofile(
                user_id=user_id,
                display_name="Showcase User",
                sex="",
                fitness_level="",
                goals=[],
                equipment=[],
                session_duration="",
                injury_history="",
                lifestyle_description="",
                sleep_quality="",
                stress_level="",
            )
        )
        session.commit()
    with Session(engine) as session:
        assert get_user("regression-user", session).display_name == "Showcase User"
