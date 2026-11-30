import type { IngredientMatch } from '@workspace/shared';
import type { FoodVariantDetail } from '../types/foods';
import type { MealIngredientDraft } from '../types/meals';
import {
  localVariantToUnitVariant,
  unitVariantToDisplayValues,
} from './foodDetails';
import { buildMealIngredientDraft } from './mealBuilderDraft';

/** A matched ingredient line as a meal builder ingredient. */
export function draftFromIngredientMatch(
  match: IngredientMatch
): MealIngredientDraft {
  // The variant is the row `GET /api/foods/food-variants` returns.
  const variant = match.variant as unknown as FoodVariantDetail;
  return buildMealIngredientDraft({
    foodId: match.food.id,
    variantId: match.variant.id,
    quantity: match.quantity,
    unit: match.unit,
    foodName: match.food.name,
    brand: match.food.brand,
    values: unitVariantToDisplayValues(localVariantToUnitVariant(variant)),
  });
}
