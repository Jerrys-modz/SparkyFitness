// Facts and vetting for text an on-device language model (Apple Intelligence) writes.
//
// The model only PHRASES. Every number is worked out in code and handed over as a fact; the reply is
// then checked against those facts before anything is shown. A reply that carries a number the facts
// do not contain (digits or a spelled-out number), medical wording, a greeting, a copied list or too
// many characters is rejected, and the app keeps its own fixed sentence instead of one it cannot
// stand behind.
//
// Pure TypeScript with no native dependency, so web, mobile and the server can all use the same
// check on any model-written line.

export interface SummaryFacts {
  /** Facts the reply must cover (when `required` is set) or may draw on. */
  readonly lines: readonly string[];
  /** Facts the reply may use but does not have to. Empty = a single list under `header`. */
  readonly optionalLines: readonly string[];
  /** Groups of lowercase phrases; a reply must contain at least one phrase of every group. */
  readonly required: readonly (readonly string[])[];
  /** Every integer token in the facts. A reply may contain only these. */
  readonly allowedNumbers: ReadonlySet<number>;
  readonly header: string;
  readonly request: string;
  /** The text handed to the model; also the cache key for the reply it produces. */
  readonly prompt: string;
}

export type SummaryRejection =
  | { reason: 'empty' }
  | { reason: 'tooLong' }
  | { reason: 'inventedNumber'; detail: string }
  | { reason: 'medicalWording'; detail: string }
  | { reason: 'greeting' }
  | { reason: 'listLike' }
  | { reason: 'missing'; detail: string };

export type SummaryVetResult =
  { ok: true; text: string } | { ok: false; rejection: SummaryRejection };

export const DEFAULT_MAX_SUMMARY_LENGTH = 320;

/** Lowercased stems matched at the start of a word. A reply containing one is never shown. */
export const SUMMARY_BANNED_STEMS: readonly string[] = [
  'diagnos',
  'apnea',
  'apnoea',
  'insomnia',
  'narcolep',
  'disorder',
  'disease',
  'illness',
  'sick',
  'doctor',
  'physician',
  'medical',
  'medicat',
  'prescri',
  'treatment',
  'condition',
  'symptom',
  'fever',
  'infection',
  'melatonin',
];

/** Openings the vet treats as a greeting. */
const GREETING_PREFIXES: readonly string[] = [
  'hello',
  'hi ',
  'hi,',
  'hey',
  'good morning',
  'good afternoon',
  'good evening',
];

/**
 * Spelled-out numbers the vet catches. "one" is left out because "no one" and "one of" read as words,
 * not counts. Each word is checked on its own, so "eighty-two" needs both 80 and 2 in the facts.
 */
const NUMBER_WORDS: Readonly<Record<string, number>> = {
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  sixty: 60,
  seventy: 70,
  eighty: 80,
  ninety: 90,
  hundred: 100,
};

/**
 * Every run of ASCII digits in `text`, as integers. A thousands group counts as one number ("1,850"
 * gives 1850, so a reply may format what the facts wrote as 1850); "7.9" gives 7 and 9.
 */
export function integerTokens(text: string): number[] {
  const out: number[] = [];
  for (const match of text.matchAll(/[0-9]{1,3}(?:,[0-9]{3})+|[0-9]+/g)) {
    const n = Number.parseInt(match[0].replace(/,/g, ''), 10);
    if (Number.isFinite(n)) out.push(n);
  }
  return out;
}

function words(lower: string): string[] {
  return lower.split(/[^\p{L}]+/u).filter((w) => w.length > 0);
}

/** `stem` at the start of a word in `lower`, so "sick" catches "sickness" but not "homesick". */
function wordStarts(stem: string, lower: string): boolean {
  let from = 0;
  for (;;) {
    const at = lower.indexOf(stem, from);
    if (at < 0) return false;
    if (at === 0 || !/\p{L}/u.test(lower[at - 1] ?? '')) return true;
    from = at + stem.length;
  }
}

export interface SummaryFactsInput {
  lines: readonly string[];
  optionalLines?: readonly string[];
  required?: readonly (readonly string[])[];
  header?: string;
  request?: string;
}

export function createSummaryFacts(input: SummaryFactsInput): SummaryFacts {
  const lines = [...input.lines];
  const optionalLines = [...(input.optionalLines ?? [])];
  const header = input.header ?? 'Facts:';
  const request = input.request ?? 'Write the summary.';
  const list = (xs: readonly string[]) => xs.map((x) => `- ${x}`).join('\n');
  const prompt =
    optionalLines.length === 0
      ? `${header}\n${list(lines)}\n\n${request}`
      : `${header}\nMust mention:\n${list(lines)}\nMay mention:\n${list(optionalLines)}\n\n${request}`;
  return {
    lines,
    optionalLines,
    required: (input.required ?? []).map((group) => [...group]),
    allowedNumbers: new Set(
      integerTokens([...lines, ...optionalLines].join(' '))
    ),
    header,
    request,
    prompt,
  };
}

/** The reply, trimmed, if it may be shown; otherwise why not. */
export function vetSummary(
  reply: string,
  facts: SummaryFacts,
  options: { maxLength?: number; allowColon?: boolean } = {}
): SummaryVetResult {
  const maxLength = options.maxLength ?? DEFAULT_MAX_SUMMARY_LENGTH;
  const text = reply.trim();
  const fail = (rejection: SummaryRejection): SummaryVetResult => ({
    ok: false,
    rejection,
  });
  if (text.length === 0) return fail({ reason: 'empty' });
  if (text.length > maxLength) return fail({ reason: 'tooLong' });
  const lower = text.toLowerCase();
  for (const stem of SUMMARY_BANNED_STEMS) {
    if (wordStarts(stem, lower)) {
      return fail({ reason: 'medicalWording', detail: stem });
    }
  }
  for (const n of integerTokens(text)) {
    if (!facts.allowedNumbers.has(n)) {
      return fail({ reason: 'inventedNumber', detail: String(n) });
    }
  }
  for (const word of words(lower)) {
    const n = NUMBER_WORDS[word];
    if (n !== undefined && !facts.allowedNumbers.has(n)) {
      return fail({ reason: 'inventedNumber', detail: word });
    }
  }
  if (GREETING_PREFIXES.some((p) => lower.startsWith(p))) {
    return fail({ reason: 'greeting' });
  }
  if (!options.allowColon && text.includes(':')) {
    return fail({ reason: 'listLike' });
  }
  for (const group of facts.required) {
    if (!group.some((phrase) => lower.includes(phrase))) {
      return fail({ reason: 'missing', detail: group[0] ?? '' });
    }
  }
  return { ok: true, text };
}

// ---------------------------------------------------------------------------
// Daily brief: where the day stands, worked out in code.
// ---------------------------------------------------------------------------

export interface DailyBriefInput {
  /** Local hour 0-23, so the brief can speak of what is left of the day. */
  hourOfDay: number;
  /** True when the brief is for today; false for a past or future day. */
  isToday: boolean;
  /** True when anything counted as eaten is logged, supplements included. */
  hasLoggedFood: boolean;
  /** The number the Dashboard calorie ring shows as eaten, so the brief never disagrees with it. */
  caloriesConsumed: number;
  /** The ring's goal (eaten plus remaining); 0 when no calorie goal is set. */
  calorieGoal: number;
  caloriesBurned: number;
  proteinConsumed: number;
  /** 0 when no protein goal is set. */
  proteinGoal: number;
  exerciseMinutes: number;
  /** 0 when no exercise goal is set. */
  exerciseMinutesGoal: number;
  /** Water in millilitres; 0 goal when none is set. */
  waterConsumedMl: number;
  waterGoalMl: number;
}

/** A difference within this share of the goal reads as "on track". */
export const BRIEF_ON_TRACK_BAND = 0.1;

function whole(n: number): number {
  return Math.max(0, Math.round(n));
}

function partOfDay(hour: number): 'morning' | 'afternoon' | 'evening' {
  if (hour < 12) return 'morning';
  if (hour < 18) return 'afternoon';
  return 'evening';
}

/**
 * The facts for the dashboard brief, or null when there is nothing worth saying: no goal and nothing
 * logged, or a day that is not today (a past day's totals do not need a model to describe them).
 */
export function dailyBriefFacts(input: DailyBriefInput): SummaryFacts | null {
  if (!input.isToday) return null;
  const hasGoal = input.calorieGoal > 0;
  if (!hasGoal && !input.hasLoggedFood) return null;

  const lines: string[] = [];
  lines.push(`Time of day: ${partOfDay(input.hourOfDay)}.`);
  if (!input.hasLoggedFood) {
    lines.push('Nothing has been logged to eat yet today.');
  } else {
    lines.push(`Calories eaten so far: ${whole(input.caloriesConsumed)}.`);
  }
  if (hasGoal) {
    lines.push(`Calorie goal: ${whole(input.calorieGoal)}.`);
    if (input.hasLoggedFood) {
      const diff = input.calorieGoal - input.caloriesConsumed;
      if (Math.abs(diff) <= input.calorieGoal * BRIEF_ON_TRACK_BAND) {
        lines.push('Calories eaten are close to the goal.');
      } else if (diff > 0) {
        lines.push(`Calories left to reach the goal: ${whole(diff)}.`);
      } else {
        lines.push(`Calories over the goal: ${whole(-diff)}.`);
      }
    }
  }
  const optional: string[] = [];
  if (input.caloriesBurned > 0) {
    optional.push(
      `Calories burned by exercise: ${whole(input.caloriesBurned)}.`
    );
  }
  if (input.proteinGoal > 0 && input.hasLoggedFood) {
    const left = input.proteinGoal - input.proteinConsumed;
    optional.push(
      left > 0
        ? `Protein so far: ${whole(input.proteinConsumed)} g of ${whole(input.proteinGoal)} g, ${whole(left)} g to go.`
        : `Protein goal of ${whole(input.proteinGoal)} g is reached.`
    );
  }
  if (input.exerciseMinutesGoal > 0) {
    optional.push(
      `Exercise today: ${whole(input.exerciseMinutes)} minutes of ${whole(input.exerciseMinutesGoal)}.`
    );
  } else if (input.exerciseMinutes > 0) {
    optional.push(`Exercise today: ${whole(input.exerciseMinutes)} minutes.`);
  }
  if (input.waterGoalMl > 0) {
    optional.push(
      `Water so far: ${whole(input.waterConsumedMl)} ml of ${whole(input.waterGoalMl)} ml.`
    );
  }
  return createSummaryFacts({
    lines,
    optionalLines: optional,
    header: 'Facts about the day so far:',
    request: 'Write the brief.',
  });
}

/** Standing instructions for the dashboard brief; tests pin them with the vet rules they back. */
export const DAILY_BRIEF_INSTRUCTIONS = [
  "You write a one or two sentence brief about where a person's eating and activity stand today.",
  'Start with the most useful point, then add at most one more detail. Do not list every fact.',
  'Use only the facts you are given. Copy every number exactly as it is written in the facts.',
  'Never calculate, round, estimate or invent a number, and do not write numbers as words.',
  'Under 40 words, speaking to the person as "you". Do not begin with a greeting.',
  'Do not give medical advice, do not diagnose, and do not name any health condition.',
  'Do not recommend products, apps or supplements, and do not mention that you are a model.',
  'Do not scold or judge. Stay neutral and practical.',
].join('\n');

export const DAILY_BRIEF_MAX_LENGTH = 240;

// ---------------------------------------------------------------------------
// Coach messages: a fixed coach line, reworded.
// ---------------------------------------------------------------------------

export const COACH_REPHRASE_INSTRUCTIONS = [
  'You reword one short message from a fitness coach so it reads naturally.',
  'Keep every fact and every number exactly as written. Never add a fact, a number or advice.',
  'One or two sentences, under 35 words, speaking to the person as "you".',
  'Do not begin with a greeting. Do not give medical advice, diagnose, or name a health condition.',
  'Do not mention that you are a model.',
].join('\n');

export const COACH_REPHRASE_MAX_LENGTH = 220;

/** Facts for rewording `fixedText`: the text itself is the only fact, so only its numbers may appear. */
export function coachRephraseFacts(fixedText: string): SummaryFacts | null {
  const text = fixedText.replace(/\s+/g, ' ').trim();
  if (text.length === 0 || text.length > COACH_REPHRASE_MAX_LENGTH) return null;
  return createSummaryFacts({
    lines: [text],
    header: 'The coach message:',
    request: 'Reword it.',
  });
}

// ---------------------------------------------------------------------------
// Free-text food logging: the model only splits a sentence into items.
// ---------------------------------------------------------------------------

/** One item the model pulled out of a sentence such as "two eggs and toast with butter". */
export interface ParsedFoodTextItem {
  /** The food as written, without the amount ("eggs", "toast"). */
  name: string;
  /** The count or amount written before it; null when none was written. */
  quantity: number | null;
  /** The unit written beside the amount ("g", "cup", "slice"); null when none. */
  unit: string | null;
}

export const MAX_PARSED_FOOD_ITEMS = 12;

const QUANTITY_WORDS: Readonly<Record<string, number>> = {
  a: 1,
  an: 1,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  half: 0.5,
  couple: 2,
  dozen: 12,
};

function stem(word: string): string {
  const w = word.toLowerCase();
  if (w.length > 4 && w.endsWith('ies')) return `${w.slice(0, -3)}y`;
  if (w.length > 3 && w.endsWith('es')) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith('s')) return w.slice(0, -1);
  return w;
}

/** The number a token writes ("2", "1.5", "1/2", "two", "half"), or null. */
function tokenValue(token: string): number | null {
  const t = token
    .toLowerCase()
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
  const frac = t.match(/^([0-9]+)\s*\/\s*([0-9]+)$/);
  if (frac) return Number(frac[1]) / Number(frac[2]);
  if (/^[0-9]+(?:[.,][0-9]+)?$/.test(t)) return Number(t.replace(',', '.'));
  return QUANTITY_WORDS[t] ?? null;
}

/** Words that end one food and start the next. */
const LIST_WORDS: ReadonlySet<string> = new Set([
  'and',
  'with',
  'plus',
  '&',
  '+',
]);

/** How many tokens before a food's name its amount may sit ("2 large eggs", "200 g of rice"). */
const QUANTITY_WINDOW = 3;

/**
 * True when `quantity` is written within a few words BEFORE the food's first word in the sentence, so
 * an amount belonging to another food (the "two" in "two eggs and toast") never counts for this one.
 */
function quantityIsWrittenBefore(
  text: string,
  firstNameWord: string,
  quantity: number
): boolean {
  const tokens = text.split(/\s+/).filter((t) => t.length > 0);
  const target = stem(firstNameWord);
  for (let i = 0; i < tokens.length; i += 1) {
    const word = words((tokens[i] ?? '').toLowerCase())[0];
    if (!word || stem(word) !== target) continue;
    // Walk back from the food, stopping at the previous food (a list word or a comma).
    for (let j = i - 1; j >= Math.max(0, i - QUANTITY_WINDOW); j -= 1) {
      const token = tokens[j] ?? '';
      if (/[,;+&]$/.test(token) || LIST_WORDS.has(token.toLowerCase())) break;
      const value = tokenValue(token);
      if (value !== null && Math.abs(value - quantity) < 1e-9) return true;
    }
  }
  return false;
}

/**
 * The items, if every one is grounded in `text`: each food name's words appear in the sentence, and
 * a quantity the model reports was actually written. Anything else (an invented food, an assumed
 * amount) rejects the whole parse so the caller falls back to plain search.
 */
export function vetParsedFoodText(
  text: string,
  items: readonly ParsedFoodTextItem[]
): ParsedFoodTextItem[] | null {
  if (items.length === 0 || items.length > MAX_PARSED_FOOD_ITEMS) return null;
  const sentenceStems = new Set(words(text.toLowerCase()).map(stem));
  const out: ParsedFoodTextItem[] = [];
  for (const item of items) {
    const name = item.name.trim();
    if (name.length === 0) return null;
    const nameWords = words(name.toLowerCase());
    if (nameWords.length === 0) return null;
    if (!nameWords.every((w) => sentenceStems.has(stem(w)))) return null;
    let quantity: number | null = item.quantity;
    if (quantity !== null) {
      if (!Number.isFinite(quantity) || quantity <= 0 || quantity > 10000)
        return null;
      if (!quantityIsWrittenBefore(text, nameWords[0] ?? '', quantity)) {
        return null;
      }
    }
    const unit = item.unit?.trim() || null;
    if (unit !== null && !sentenceStems.has(stem(unit.toLowerCase())))
      return null;
    // The same food with the same amount twice is one item.
    const duplicate = out.some(
      (o) =>
        o.name.toLowerCase() === name.toLowerCase() &&
        o.quantity === quantity &&
        o.unit === unit
    );
    if (duplicate) continue;
    out.push({ name, quantity, unit });
  }
  return out;
}
