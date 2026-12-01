import { looksLikeTypedMeal } from '../../src/hooks/useTypedMealParse';

describe('looksLikeTypedMeal', () => {
  it('is true for a sentence that lists foods', () => {
    expect(looksLikeTypedMeal('two eggs and toast')).toBe(true);
    expect(looksLikeTypedMeal('oats, banana, milk')).toBe(true);
    expect(looksLikeTypedMeal('chicken with rice')).toBe(true);
  });

  it('is false for a single food or a short phrase', () => {
    expect(looksLikeTypedMeal('chicken')).toBe(false);
    expect(looksLikeTypedMeal('greek yoghurt')).toBe(false);
    expect(looksLikeTypedMeal('bread and')).toBe(false);
  });
});
