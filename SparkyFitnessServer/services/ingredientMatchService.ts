import { log } from '../config/logging.js';
import {
  findFoodMatchCandidates,
  type FoodMatchCandidateRow,
} from '../models/food.js';
import { getFoodVariantsByFoodId } from '../models/foodVariant.js';
import { loadUserTimezone } from '../utils/timezoneLoader.js';
import { daysSince } from '../utils/daysSince.js';
import {
  MATCH_PRESELECT_SCORE,
  importedLineAmount,
  ingredientMatchText,
  scoreFoodMatch,
  todayInZone,
  type IngredientMatch,
  type IngredientMatchRequest,
  type IngredientMatchResponse,
} from '@workspace/shared';

type Line = IngredientMatchRequest['lines'][number];
type VariantRow = IngredientMatch['variant'];

/**
 * The best of the person's own foods for each line, when it is a confident
 * name match (`MATCH_PRESELECT_SCORE`, the bar the photo estimate uses to
 * preselect) and the line's amount can be put in one of its servings. A line
 * with no amount, or whose unit fits none of the food's servings, gets null,
 * so the person matches it by hand. Saves nothing.
 */
export async function matchIngredientLines(
  userId: string,
  input: IngredientMatchRequest
): Promise<IngredientMatchResponse> {
  const matches: Array<IngredientMatch | null> = input.lines.map(() => null);
  const terms = input.lines.map((line, index) => ({
    key: String(index),
    term: line.quantity === null ? '' : ingredientMatchText(line.name),
  }));

  let candidates: Map<string, FoodMatchCandidateRow[]>;
  try {
    candidates = await findFoodMatchCandidates(userId, terms, {
      limitPerTerm: 8,
    });
  } catch (error) {
    log(
      'warn',
      `[ingredientMatchService] candidate lookup failed: ${
        error instanceof Error ? error.message : String(error)
      }`
    );
    return { matches };
  }
  const today = todayInZone(await loadUserTimezone(userId));

  for (const { key, term } of terms) {
    const line = input.lines[Number(key)]!;
    const best = (candidates.get(key) ?? [])
      .map((row) => ({
        row,
        score: scoreFoodMatch({
          candidateName: ingredientMatchText(row.food_name),
          candidateBrand: row.brand,
          queryName: term,
          isOwnFood: row.user_id === userId,
          daysSinceLastUsed: daysSince(row.last_used, today),
        }).score,
      }))
      .filter((entry) => entry.score >= MATCH_PRESELECT_SCORE)
      .sort((a, b) => b.score - a.score)[0];
    if (!best) continue;
    matches[Number(key)] = await withServing(userId, best.row, line);
  }
  return { matches };
}

/** The food with the first of its servings (default first) the line fits. */
async function withServing(
  userId: string,
  row: FoodMatchCandidateRow,
  line: Line
): Promise<IngredientMatch | null> {
  const variants = (await getFoodVariantsByFoodId(
    row.food_id,
    userId
  )) as VariantRow[];
  const ordered = [...variants].sort(
    (a, b) => Number(b.is_default === true) - Number(a.is_default === true)
  );
  for (const variant of ordered) {
    const servingSize = Number(variant.serving_size);
    const quantity = importedLineAmount(line, {
      serving_size: servingSize,
      serving_unit: variant.serving_unit,
    });
    if (quantity === null || !(quantity > 0)) continue;
    return {
      food: { id: row.food_id, name: row.food_name, brand: row.brand },
      variant,
      quantity: Math.round(quantity * 100) / 100,
      unit: variant.serving_unit,
    };
  }
  return null;
}

export default { matchIngredientLines };
