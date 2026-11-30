/*
 * The text an imported ingredient line is matched to foods with. Recipes name
 * an ingredient with its size and preparation ("2 large eggs", "parmesan
 * cheese, grated"); the food is just "Egg" or "Parmesan Cheese". Both sides go
 * through `ingredientMatchText`, so the shared `scoreFoodMatch` compares the
 * words that name the food, singular, without the rest.
 */

/** Words that describe how an ingredient is cut, sized or prepared. */
const DESCRIPTOR_WORDS = new Set([
  'a',
  'an',
  'and',
  'or',
  'of',
  'the',
  'to',
  'for',
  'large',
  'medium',
  'small',
  'extra',
  'fresh',
  'freshly',
  'chopped',
  'finely',
  'roughly',
  'coarsely',
  'minced',
  'diced',
  'sliced',
  'grated',
  'shredded',
  'crushed',
  'ground',
  'peeled',
  'softened',
  'melted',
  'room',
  'temperature',
  'divided',
  'optional',
  'taste',
  'packed',
  'heaping',
  'level',
  'about',
  'plus',
  'more',
  'needed',
]);

function singular(word: string): string {
  if (word.length > 4 && word.endsWith('ies')) return `${word.slice(0, -3)}y`;
  if (word.length > 3 && /(ches|shes|xes|oes)$/.test(word))
    return word.slice(0, -2);
  if (word.length > 3 && word.endsWith('s') && !word.endsWith('ss'))
    return word.slice(0, -1);
  return word;
}

function words(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/\(.*?\)/g, ' ')
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .map(singular);
}

/**
 * The words that name the ingredient: what comes before a comma ("parmesan
 * cheese, grated"), without size and preparation words. "Ground" is kept
 * when it is all there is besides one word ("ground beef" keeps both).
 */
function ingredientKeyWords(name: string): string[] {
  const head = name.split(',')[0] ?? name;
  const all = words(head);
  const kept = all.filter((word) => !DESCRIPTOR_WORDS.has(word));
  if (kept.length === 1 && all.includes('ground')) return ['ground', ...kept];
  return kept;
}

/**
 * The words that name a food or ingredient, singular, joined by spaces:
 * "Large Eggs" and "2 large eggs" both give "egg".
 */
export function ingredientMatchText(name: string): string {
  return ingredientKeyWords(name).join(' ');
}
