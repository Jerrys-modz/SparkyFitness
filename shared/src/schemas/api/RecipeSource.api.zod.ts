import { z } from 'zod';
import type { RecipeStep } from './Recipe.api.zod.ts';

/**
 * Reading a recipe from a web page, pasted text or a photo
 * (`POST /api/v2/recipe-imports/source`). Nothing is saved: the answer
 * pre-fills the meal editor, where each ingredient is matched to a food.
 */
export const RECIPE_SOURCE_LIMITS = {
  urlMaxLength: 2048,
  textMaxLength: 20000,
  /** Base64 characters of a photo (about 10 MB of image). */
  imageMaxLength: 14_000_000,
  maxIngredients: 100,
  ingredientMaxLength: 300,
} as const;

export const RECIPE_SOURCE_IMAGE_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
] as const;

export const recipeSourceRequestSchema = z.discriminatedUnion('kind', [
  z
    .object({
      kind: z.literal('url'),
      url: z.string().trim().min(1).max(RECIPE_SOURCE_LIMITS.urlMaxLength),
    })
    .strict(),
  z
    .object({
      kind: z.literal('text'),
      text: z.string().trim().min(1).max(RECIPE_SOURCE_LIMITS.textMaxLength),
    })
    .strict(),
  z
    .object({
      kind: z.literal('image'),
      image: z.string().min(1).max(RECIPE_SOURCE_LIMITS.imageMaxLength),
      mimeType: z.enum(RECIPE_SOURCE_IMAGE_TYPES),
    })
    .strict(),
]);
export type RecipeSourceRequest = z.infer<typeof recipeSourceRequestSchema>;

/** One ingredient line as written, with what could be read from it. */
export interface ImportedRecipeIngredient {
  text: string;
  quantity: number | null;
  unit: string | null;
  name: string;
}

/** A recipe read from a source, ready to pre-fill the meal editor. */
export interface ImportedRecipe {
  /** `structured`: the page's own schema.org Recipe data; `ai`: read by the AI service. */
  method: 'structured' | 'ai';
  name: string;
  description: string | null;
  servings: number | null;
  prepMinutes: number | null;
  cookMinutes: number | null;
  sourceUrl: string | null;
  imageUrl: string | null;
  tags: string[];
  steps: RecipeStep[];
  ingredients: ImportedRecipeIngredient[];
}

/** Error codes the endpoint answers with; each app words them. */
export const RECIPE_SOURCE_ERROR_CODES = [
  'INVALID_URL',
  'URL_BLOCKED',
  'FETCH_FAILED',
  'NOT_HTML',
  'TOO_LARGE',
  'NO_RECIPE_FOUND',
  'AI_UNAVAILABLE',
  'AI_FAILED',
] as const;
export type RecipeSourceErrorCode = (typeof RECIPE_SOURCE_ERROR_CODES)[number];

export function isRecipeSourceErrorCode(
  value: unknown
): value is RecipeSourceErrorCode {
  return (
    typeof value === 'string' &&
    (RECIPE_SOURCE_ERROR_CODES as readonly string[]).includes(value)
  );
}

/**
 * Matching an imported recipe's ingredient lines to the person's foods
 * (`POST /api/v2/recipe-imports/match`). Nothing is saved: each confident
 * match comes back with the serving to use and the line's amount in it, and
 * the apps add it to the meal editor for the person to check.
 */
export const ingredientMatchRequestSchema = z
  .object({
    lines: z
      .array(
        z
          .object({
            name: z
              .string()
              .trim()
              .min(1)
              .max(RECIPE_SOURCE_LIMITS.ingredientMaxLength),
            quantity: z.number().positive().finite().nullable(),
            unit: z.string().trim().min(1).max(40).nullable(),
          })
          .strict()
      )
      .min(1)
      .max(RECIPE_SOURCE_LIMITS.maxIngredients),
  })
  .strict();
export type IngredientMatchRequest = z.infer<
  typeof ingredientMatchRequestSchema
>;

/** A line matched to a food: the serving to use and the amount in its unit. */
export interface IngredientMatch {
  food: { id: string; name: string; brand: string | null };
  /** The serving row, shaped as `GET /api/foods/food-variants` returns it. */
  variant: Record<string, unknown> & {
    id: string;
    serving_size: number;
    serving_unit: string;
  };
  quantity: number;
  unit: string;
}

/** One entry per line asked about, in order; null where nothing fits well. */
export interface IngredientMatchResponse {
  matches: Array<IngredientMatch | null>;
}
