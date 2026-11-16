ALTER TABLE workout_workoutlog
    ADD COLUMN IF NOT EXISTS submission_id uuid;

CREATE UNIQUE INDEX IF NOT EXISTS workout_workoutlog_submission_id_key
    ON workout_workoutlog (submission_id);
