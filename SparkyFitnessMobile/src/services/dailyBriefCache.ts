import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = '@SparkyFitness/dailyBrief:v1';

/** The last accepted brief and the prompt it answered. One entry: only the current day matters. */
export interface CachedDailyBrief {
  date: string;
  prompt: string;
  text: string;
}

export async function loadDailyBrief(): Promise<CachedDailyBrief | null> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedDailyBrief>;
    if (
      typeof parsed.date === 'string' &&
      typeof parsed.prompt === 'string' &&
      typeof parsed.text === 'string'
    ) {
      return { date: parsed.date, prompt: parsed.prompt, text: parsed.text };
    }
  } catch {
    // A damaged cache is the same as none: the brief is written again.
  }
  return null;
}

export async function saveDailyBrief(brief: CachedDailyBrief): Promise<void> {
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(brief));
  } catch {
    // The brief only saves a rewrite; failing to keep it loses nothing.
  }
}
