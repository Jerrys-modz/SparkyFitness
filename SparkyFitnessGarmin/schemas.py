from pydantic import BaseModel


class GarminLoginRequest(BaseModel):
    email: str
    password: str
    user_id: str


class HeartRateZonesRequest(BaseModel):
    user_id: str
    tokens: str


class GearRequest(BaseModel):
    user_id: str
    tokens: str


class WeighInItem(BaseModel):
    date: str
    weight_kg: float
    body_fat_percentage: float | None = None


class PushWeightRequest(BaseModel):
    user_id: str
    tokens: str
    entries: list[WeighInItem]


class HealthAndWellnessRequest(BaseModel):
    user_id: str
    tokens: str
    start_date: str
    end_date: str
    metric_types: list[str] = []
    data_source: str | None = None
    save_mock_data: bool | None = None


class ActivitiesAndWorkoutsRequest(BaseModel):
    user_id: str
    tokens: str
    start_date: str
    end_date: str
    activity_type: str | None = None
    data_source: str | None = None
    save_mock_data: bool | None = None


class NutritionDiaryRequest(BaseModel):
    user_id: str
    tokens: str
    start_date: str
    end_date: str
    data_source: str | None = None
    save_mock_data: bool | None = None


class RunWorkoutStep(BaseModel):
    kind: str  # warmup | work | recovery | cooldown
    seconds: int
    meters: int | None = None  # ends on distance instead of time
    pace_min_seconds_per_km: int | None = None
    pace_max_seconds_per_km: int | None = None
    heart_rate_min_bpm: int | None = None
    heart_rate_max_bpm: int | None = None


class PushRunWorkoutRequest(BaseModel):
    user_id: str
    tokens: str
    name: str
    date: str  # YYYY-MM-DD, the day to schedule it on
    activity: str = "run"  # run | walk
    indoor: bool = False  # treadmill: heart-rate targets only, no pace bands
    steps: list[RunWorkoutStep]


class RunWorkoutItem(BaseModel):
    name: str
    date: str  # YYYY-MM-DD
    activity: str = "run"
    indoor: bool = False
    steps: list[RunWorkoutStep]


class PushRunWeekRequest(BaseModel):
    user_id: str
    tokens: str
    workouts: list[RunWorkoutItem]


class StrengthSet(BaseModel):
    reps: int | None = None
    weight_kg: float | None = None
    duration_seconds: int | None = None
    rest_seconds: int | None = None


class StrengthExercise(BaseModel):
    name: str
    sets: list[StrengthSet] = []


class PushStrengthWorkoutRequest(BaseModel):
    user_id: str
    tokens: str
    name: str
    date: str  # YYYY-MM-DD, the day to schedule it on
    exercises: list[StrengthExercise]


class CoursePoint(BaseModel):
    lat: float
    lon: float
    alt: float | None = None


class PushCourseRequest(BaseModel):
    user_id: str
    tokens: str
    name: str
    activity: str = "run"
    points: list[CoursePoint]
