"""Send weigh-ins to Garmin Connect without duplicating what it already has."""

from typing import Any

# A weigh-in already on Garmin within this many kilograms counts as the same
# one: a scale or this app's own earlier sync put it there.
SAME_WEIGHT_KG = 0.15

# Garmin stamps a weigh-in with a time; a day's single entry gets this one.
WEIGH_IN_TIME = "07:00:00"


def garmin_has_weight(garmin: Any, day: str, weight_kg: float) -> bool:
    """True when Garmin already holds a weigh-in for `day` near `weight_kg`."""
    daily = garmin.get_daily_weigh_ins(day) or {}
    for item in daily.get("dateWeightList") or []:
        grams = item.get("weight")
        if isinstance(grams, (int, float)) and abs(grams / 1000.0 - weight_kg) <= SAME_WEIGHT_KG:
            return True
    return False


def push_weigh_in(garmin: Any, entry: dict) -> str:
    """Send one day's weigh-in. Returns 'sent' or 'already_on_garmin'."""
    day = entry["date"]
    weight = float(entry["weight_kg"])
    if garmin_has_weight(garmin, day, weight):
        return "already_on_garmin"
    timestamp = f"{day}T{WEIGH_IN_TIME}"
    fat = entry.get("body_fat_percentage")
    if fat is not None:
        garmin.add_body_composition(timestamp, weight, percent_fat=float(fat))
    else:
        garmin.add_weigh_in(weight, "kg", timestamp)
    return "sent"
