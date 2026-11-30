import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ingredientMatchText } from '@workspace/shared';

const findFoodMatchCandidatesMock = vi.fn();
vi.mock('../models/food.js', () => ({
  findFoodMatchCandidates: (...args: unknown[]) =>
    findFoodMatchCandidatesMock(...(args as [])),
}));
const getFoodVariantsByFoodIdMock = vi.fn();
vi.mock('../models/foodVariant.js', () => ({
  getFoodVariantsByFoodId: (...args: unknown[]) =>
    getFoodVariantsByFoodIdMock(...(args as [])),
}));
vi.mock('../config/logging.js', () => ({ log: vi.fn() }));
vi.mock('../utils/timezoneLoader.js', () => ({
  loadUserTimezone: vi.fn(async () => 'UTC'),
}));

const { matchIngredientLines } =
  await import('../services/ingredientMatchService.js');

const USER = 'user-1';

function candidate(overrides: Record<string, unknown>) {
  return {
    query_key: '0',
    food_id: 'food-1',
    food_name: 'Egg',
    brand: null,
    user_id: USER,
    variant_id: 'v-1',
    serving_size: 50,
    serving_unit: 'g',
    last_used: null,
    ...overrides,
  };
}

describe('ingredientMatchText', () => {
  it('keeps the words that name the food, singular', () => {
    expect(ingredientMatchText('large eggs')).toBe('egg');
    expect(ingredientMatchText('parmesan cheese, grated')).toBe(
      'parmesan cheese'
    );
    expect(ingredientMatchText('Freshly Ground Black Pepper')).toBe(
      'black pepper'
    );
    expect(ingredientMatchText('ground beef')).toBe('ground beef');
    expect(ingredientMatchText('Tomatoes (canned)')).toBe('tomato');
  });
});

describe('matchIngredientLines', () => {
  beforeEach(() => vi.clearAllMocks());

  it('matches a line to a close food and puts its amount in a serving', async () => {
    findFoodMatchCandidatesMock.mockResolvedValue(
      new Map([['0', [candidate({})]]])
    );
    getFoodVariantsByFoodIdMock.mockResolvedValue([
      { id: 'v-1', serving_size: '50', serving_unit: 'g', is_default: true },
    ]);
    const result = await matchIngredientLines(USER, {
      lines: [{ name: 'large eggs', quantity: 2, unit: null }],
    });
    expect(findFoodMatchCandidatesMock).toHaveBeenCalledWith(
      USER,
      [{ key: '0', term: 'egg' }],
      { limitPerTerm: 8 }
    );
    expect(result.matches[0]).toMatchObject({
      food: { id: 'food-1', name: 'Egg' },
      variant: { id: 'v-1' },
      quantity: 100,
      unit: 'g',
    });
  });

  it('leaves a line unmatched when the name is not close enough', async () => {
    findFoodMatchCandidatesMock.mockResolvedValue(
      new Map([
        [
          '0',
          [candidate({ food_name: 'Parmesan Cheese Crackers with Rosemary' })],
        ],
      ])
    );
    const result = await matchIngredientLines(USER, {
      lines: [{ name: 'parmesan cheese', quantity: 0.5, unit: 'cup' }],
    });
    expect(result.matches).toEqual([null]);
    expect(getFoodVariantsByFoodIdMock).not.toHaveBeenCalled();
  });

  it('uses a serving the unit converts to, and skips lines with no amount', async () => {
    findFoodMatchCandidatesMock.mockResolvedValue(
      new Map([
        [
          '0',
          [candidate({ food_name: 'Garlic Powder', serving_unit: 'serving' })],
        ],
      ])
    );
    getFoodVariantsByFoodIdMock.mockResolvedValue([
      {
        id: 'v-1',
        serving_size: '1',
        serving_unit: 'serving',
        is_default: true,
      },
      { id: 'v-2', serving_size: '1', serving_unit: 'tbsp', is_default: false },
    ]);
    const result = await matchIngredientLines(USER, {
      lines: [
        { name: 'garlic powder', quantity: 1, unit: 'tsp' },
        { name: 'salt', quantity: null, unit: null },
      ],
    });
    expect(result.matches[0]).toMatchObject({
      variant: { id: 'v-2' },
      unit: 'tbsp',
    });
    expect(result.matches[0]?.quantity).toBeCloseTo(0.33, 2);
    expect(result.matches[1]).toBeNull();
  });

  it('answers no matches when the lookup fails', async () => {
    findFoodMatchCandidatesMock.mockRejectedValue(new Error('down'));
    const result = await matchIngredientLines(USER, {
      lines: [{ name: 'egg', quantity: 1, unit: null }],
    });
    expect(result.matches).toEqual([null]);
  });
});
