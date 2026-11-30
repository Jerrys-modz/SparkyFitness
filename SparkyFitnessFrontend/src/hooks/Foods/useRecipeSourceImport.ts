import { useMutation } from '@tanstack/react-query';
import {
  isRecipeSourceErrorCode,
  type ImportedRecipe,
  type IngredientMatchRequest,
  type IngredientMatchResponse,
  type RecipeSourceErrorCode,
  type RecipeSourceRequest,
} from '@workspace/shared';
import { HttpApiError } from '@/api/api';
import {
  matchRecipeIngredients,
  readRecipeSource,
} from '@/api/Foods/recipeImportService';

/** Reads a recipe from a web link, text or a photo. Nothing is saved. */
export const useRecipeSourceImport = (
  onImported: (recipe: ImportedRecipe) => void
) =>
  useMutation({
    mutationFn: (body: RecipeSourceRequest) => readRecipeSource(body),
    onSuccess: onImported,
  });

/**
 * Matches an imported recipe's lines to the person's own foods. A failure
 * shows nothing: the lines simply stay to match by hand.
 */
export const useIngredientAutoMatch = (
  onMatched: (response: IngredientMatchResponse) => void,
  onFailed: () => void
) =>
  useMutation({
    mutationFn: (body: IngredientMatchRequest) => matchRecipeIngredients(body),
    onSuccess: onMatched,
    onError: onFailed,
    meta: { silentError: true },
  });

/** The server's error code for a failed read, or null for any other error. */
export const recipeSourceErrorCode = (
  error: unknown
): RecipeSourceErrorCode | null => {
  const code = error instanceof HttpApiError ? error.code : undefined;
  return isRecipeSourceErrorCode(code) ? code : null;
};
