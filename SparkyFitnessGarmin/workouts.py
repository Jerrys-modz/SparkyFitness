"""Build a structured Garmin Connect running workout from Sparky run program steps."""

from __future__ import annotations

from typing import Any

from garminconnect.workout import (
    RunningWorkout,
    TargetType,
    WorkoutSegment,
    create_cooldown_step,
    create_interval_step,
    create_recovery_step,
    create_warmup_step,
)

RUNNING_SPORT_TYPE = {"sportTypeId": 1, "sportTypeKey": "running", "displayOrder": 1}

_PACE_TARGET = {
    "workoutTargetTypeId": TargetType.PACE_ZONE,
    "workoutTargetTypeKey": "pace.zone",
    "displayOrder": 1,
}
_HEART_RATE_TARGET = {
    "workoutTargetTypeId": TargetType.HEART_RATE_ZONE,
    "workoutTargetTypeKey": "heart.rate.zone",
    "displayOrder": 1,
}


def _target(step: dict[str, Any], indoor: bool = False) -> dict[str, Any]:
    """Target kwargs for create_interval_step.

    A pace band beats a heart-rate band outdoors. Indoors the watch's pace comes
    from the wrist or a foot pod and drifts, so pace bands are left off and only
    a heart-rate band (which a treadmill does not affect) steers the step.
    """
    pace_fast = step.get("pace_min_seconds_per_km")
    pace_slow = step.get("pace_max_seconds_per_km")
    if pace_fast and pace_slow and not indoor:
        # Garmin wants m/s; the slower pace is the lower limit.
        return {
            "target_type": _PACE_TARGET,
            "target_value_one": 1000.0 / pace_slow,
            "target_value_two": 1000.0 / pace_fast,
        }
    hr_min = step.get("heart_rate_min_bpm")
    hr_max = step.get("heart_rate_max_bpm")
    if hr_min and hr_max:
        return {
            "target_type": _HEART_RATE_TARGET,
            "target_value_one": float(hr_min),
            "target_value_two": float(hr_max),
        }
    return {}


def _build_step(step: dict[str, Any], order: int, indoor: bool = False):
    seconds = float(step["seconds"])
    kind = step["kind"]
    target = _target(step, indoor)
    if kind == "warmup" and not target:
        return create_warmup_step(seconds, order)
    if kind == "cooldown" and not target:
        return create_cooldown_step(seconds, order)
    if kind == "recovery" and not target:
        return create_recovery_step(seconds, order)
    if kind == "work" or target:
        return create_interval_step(seconds, order, **target)
    raise ValueError(f"Unknown step kind: {kind}")


def _description(activity: str, indoor: bool) -> str | None:
    notes = []
    if activity == "walk":
        notes.append("Walking workout (Garmin has no walking workout type)")
    if indoor:
        notes.append("Treadmill: pace targets left off, heart-rate targets kept")
    return ". ".join(notes) or None


def build_running_workout(
    name: str,
    steps: list[dict[str, Any]],
    activity: str = "run",
    indoor: bool = False,
) -> dict[str, Any]:
    """The JSON Garmin Connect accepts for a workout made of these steps."""
    if not steps:
        raise ValueError("A workout needs at least one step.")
    # Garmin Connect has no walking workout type, so a walking program goes up
    # as a running-type workout and says so in its description.
    sport_type = RUNNING_SPORT_TYPE
    garmin_steps = [_build_step(step, index + 1, indoor) for index, step in enumerate(steps)]
    workout = RunningWorkout(
        workoutName=name[:80],
        sportType=sport_type,
        estimatedDurationInSecs=int(sum(float(s["seconds"]) for s in steps)),
        description=_description(activity, indoor),
        workoutSegments=[
            WorkoutSegment(
                segmentOrder=1, sportType=sport_type, workoutSteps=garmin_steps
            )
        ],
    )
    return workout.to_dict()
