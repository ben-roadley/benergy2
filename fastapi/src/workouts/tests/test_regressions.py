from types import SimpleNamespace
from unittest.mock import Mock, patch
from uuid import uuid4
from datetime import datetime, timezone

import pytest

from src.workouts.schemas import WorkoutPutPayload, WorkoutUpdatePayload
from src.workouts.services import (
    update_workout_from_payload,
    validate_allowed_update,
    workout_log_create,
)


@pytest.mark.parametrize("payload_type", [WorkoutPutPayload, WorkoutUpdatePayload])
@pytest.mark.parametrize("description", [None, ""])
def test_workout_descriptions_are_never_null(payload_type, description):
    payload = payload_type(name="Workout", exercises=[], description=description)
    assert payload.description == ""


def test_locked_workout_rejects_top_level_changes_before_patching_sets():
    session = Mock()
    with (
        patch("src.workouts.services.is_workout_editable", return_value=False),
        patch("src.workouts.services.patch_existing_sets") as patch_sets,
        pytest.raises(ValueError, match="only SetOfReps"),
    ):
        update_workout_from_payload(session, Mock(), {"name": "Changed"}, [])
    patch_sets.assert_not_called()
    session.commit.assert_not_called()


def test_locked_workout_rejects_changed_rest_time():
    session = Mock()
    exercise = SimpleNamespace(
        id=1, order=1, exercise_definition_id="bench", rest_time_after=60
    )
    session.exec.return_value.all.return_value = [exercise]
    allowed, message = validate_allowed_update(
        session,
        Mock(id=1),
        [
            {
                "exercise_definition_slug": "bench",
                "rest_time_after": 90,
                "sets_of_reps": [],
            }
        ],
    )
    assert not allowed
    assert "rest time" in message


def test_replayed_submission_returns_existing_log_without_writes():
    session = Mock()
    existing = SimpleNamespace(user_id=1, workout_id=2)
    session.exec.return_value.one_or_none.return_value = existing
    with patch("src.workouts.services.get_workout", return_value=Mock(id=2)):
        assert workout_log_create(1, 2, [], session, submission_id=uuid4()) is existing
    session.add.assert_not_called()
    session.commit.assert_not_called()


@pytest.mark.parametrize("user_id,workout_id", [(7, 2), (1, 7)])
def test_submission_id_cannot_be_reused_for_another_owner_or_workout(
    user_id, workout_id
):
    session = Mock()
    session.exec.return_value.one_or_none.return_value = SimpleNamespace(
        user_id=user_id, workout_id=workout_id
    )
    with (
        patch("src.workouts.services.get_workout", return_value=Mock(id=2)),
        pytest.raises(ValueError, match="already in use"),
    ):
        workout_log_create(1, 2, [], session, submission_id=uuid4())
    session.add.assert_not_called()


def test_new_submission_preserves_completion_time():
    session = Mock()
    session.exec.return_value.one_or_none.return_value = None
    session.exec.return_value.all.return_value = []
    completed_at = datetime(2026, 11, 9, 12, 0, tzinfo=timezone.utc)
    submission_id = uuid4()
    with patch("src.workouts.services.get_workout", return_value=Mock(id=2)):
        result = workout_log_create(
            1, 2, [], session, submission_id=submission_id, completed_at=completed_at
        )
    assert result.submission_id == submission_id
    assert result.completed_at == completed_at
