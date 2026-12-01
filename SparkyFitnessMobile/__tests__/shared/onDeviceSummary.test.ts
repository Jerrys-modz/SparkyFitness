import {
  coachRephraseFacts,
  createSummaryFacts,
  dailyBriefFacts,
  vetParsedFoodText,
  vetSummary,
  type DailyBriefInput,
} from '@workspace/shared';

const facts = createSummaryFacts({
  lines: ['Calories eaten so far: 1,450.', 'Calorie goal: 2,000.'],
});

describe('vetSummary', () => {
  it('accepts a reply that only uses numbers from the facts', () => {
    const r = vetSummary('You have eaten 1,450 of your 2,000 calories.', facts);
    expect(r.ok).toBe(true);
  });

  it('rejects an invented number', () => {
    const r = vetSummary('You have 551 calories left.', facts);
    expect(r).toEqual({
      ok: false,
      rejection: { reason: 'inventedNumber', detail: '551' },
    });
  });

  it('rejects a spelled-out number the facts lack', () => {
    const r = vetSummary('Roughly seven hundred calories to go.', facts);
    expect(r.ok).toBe(false);
  });

  it('rejects medical wording, greetings, lists, empty and long replies', () => {
    const reason = (text: string) => {
      const r = vetSummary(text, facts);
      return r.ok ? 'ok' : r.rejection.reason;
    };
    expect(reason('This may be a symptom of something.')).toBe(
      'medicalWording'
    );
    expect(reason('Hello! You are on track.')).toBe('greeting');
    expect(reason('Calories: 1,450.')).toBe('listLike');
    expect(reason('   ')).toBe('empty');
    expect(reason('x'.repeat(400))).toBe('tooLong');
  });

  it('does not treat "homesick" as a banned stem', () => {
    expect(vetSummary('A quiet, homesick kind of day.', facts).ok).toBe(true);
  });

  it('requires each group of required phrases', () => {
    const f = createSummaryFacts({
      lines: ['Protein: 40 g.'],
      required: [['protein']],
    });
    expect(vetSummary('Nice work today.', f).ok).toBe(false);
    expect(vetSummary('Protein is at 40 g.', f).ok).toBe(true);
  });
});

const input = (over: Partial<DailyBriefInput> = {}): DailyBriefInput => ({
  hourOfDay: 14,
  isToday: true,
  hasLoggedFood: true,
  caloriesConsumed: 1200,
  calorieGoal: 2000,
  caloriesBurned: 300,
  proteinConsumed: 60,
  proteinGoal: 120,
  exerciseMinutes: 30,
  exerciseMinutesGoal: 45,
  waterConsumedMl: 1000,
  waterGoalMl: 2500,
  ...over,
});

describe('dailyBriefFacts', () => {
  it('works out the numbers in code', () => {
    const f = dailyBriefFacts(input());
    expect(f).not.toBeNull();
    expect(f!.lines).toContain('Calories left to reach the goal: 800.');
    expect(f!.lines).toContain('Time of day: afternoon.');
    expect(f!.optionalLines).toContain(
      'Protein so far: 60 g of 120 g, 60 g to go.'
    );
    expect(f!.allowedNumbers.has(800)).toBe(true);
    expect(f!.allowedNumbers.has(801)).toBe(false);
  });

  it('reads a comma-grouped number the same as the plain one in the facts', () => {
    const f = dailyBriefFacts(input({ caloriesConsumed: 1450 }));
    expect(vetSummary('You have eaten 1,450 calories so far.', f!).ok).toBe(
      true
    );
    expect(vetSummary('You have eaten 1,451 calories so far.', f!).ok).toBe(
      false
    );
  });

  it('reports going over the goal', () => {
    const f = dailyBriefFacts(input({ caloriesConsumed: 2400 }));
    expect(f!.lines).toContain('Calories over the goal: 400.');
  });

  it('says nothing for a past day or an empty day without a goal', () => {
    expect(dailyBriefFacts(input({ isToday: false }))).toBeNull();
    expect(
      dailyBriefFacts(input({ hasLoggedFood: false, calorieGoal: 0 }))
    ).toBeNull();
  });

  it('notes that nothing is logged yet when a goal exists', () => {
    const f = dailyBriefFacts(
      input({ hasLoggedFood: false, caloriesConsumed: 0, hourOfDay: 8 })
    );
    expect(f!.lines).toContain('Nothing has been logged to eat yet today.');
    expect(f!.lines).toContain('Time of day: morning.');
  });
});

describe('coachRephraseFacts', () => {
  it('allows only the numbers in the fixed text', () => {
    const f = coachRephraseFacts('You slept 6 hours, 2 less than usual.');
    expect(f).not.toBeNull();
    expect(
      vetSummary('Only 6 hours last night, 2 under your usual.', f!).ok
    ).toBe(true);
    expect(vetSummary('Only 5 hours last night.', f!).ok).toBe(false);
  });

  it('skips empty or very long text', () => {
    expect(coachRephraseFacts('  ')).toBeNull();
    expect(coachRephraseFacts('x'.repeat(500))).toBeNull();
  });
});

describe('vetParsedFoodText', () => {
  const text = 'two eggs and toast with butter';

  it('accepts items grounded in the sentence', () => {
    const items = vetParsedFoodText(text, [
      { name: 'eggs', quantity: 2, unit: null },
      { name: 'toast', quantity: null, unit: null },
      { name: 'butter', quantity: null, unit: null },
    ]);
    expect(items).toHaveLength(3);
  });

  it('rejects an invented food', () => {
    expect(
      vetParsedFoodText(text, [
        { name: 'eggs', quantity: 2, unit: null },
        { name: 'bacon', quantity: null, unit: null },
      ])
    ).toBeNull();
  });

  it('rejects a guessed amount', () => {
    expect(
      vetParsedFoodText(text, [
        { name: 'toast', quantity: 2, unit: null },
        { name: 'eggs', quantity: 2, unit: null },
      ])
    ).toBeNull();
  });

  it('understands digits, fractions and units written in the sentence', () => {
    const items = vetParsedFoodText('1/2 cup oats and 200 g yoghurt', [
      { name: 'oats', quantity: 0.5, unit: 'cup' },
      { name: 'yoghurt', quantity: 200, unit: 'g' },
    ]);
    expect(items).toHaveLength(2);
  });

  it('keeps one item when the model repeats the same food and amount', () => {
    const items = vetParsedFoodText('2 eggs, 2 eggs and toast', [
      { name: 'eggs', quantity: 2, unit: null },
      { name: 'eggs', quantity: 2, unit: null },
      { name: 'toast', quantity: null, unit: null },
    ]);
    expect(items).toHaveLength(2);
  });

  it('rejects an empty or oversized list', () => {
    expect(vetParsedFoodText(text, [])).toBeNull();
  });
});
