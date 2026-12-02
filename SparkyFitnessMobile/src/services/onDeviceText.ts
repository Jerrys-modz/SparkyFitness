import {
  vetParsedFoodText,
  vetSummary,
  type ParsedFoodTextItem,
  type SummaryFacts,
} from '@workspace/shared';
import OnDeviceNutritionModule from '../../modules/on-device-nutrition';
import i18n from '../localization/i18n';
import { addLog } from './LogService';

/** One retry, in a fresh session: a stray number is usually gone the second time. */
const ATTEMPTS = 2;
/** Low, so the same facts give nearly the same sentence. */
const TEMPERATURE = 0.3;

/** True on iOS 26+ with Apple Intelligence on and the model ready. */
export function isOnDeviceTextAvailable(): boolean {
  try {
    return OnDeviceNutritionModule?.isTextAvailable?.() === true;
  } catch {
    return false;
  }
}

/**
 * The vet's banned stems, greetings and spelled-out numbers are English, so prose is only written
 * while the app is in English; in another language a reply could pass with an invented number word.
 */
function isEnglishApp(): boolean {
  const language = i18n.resolvedLanguage ?? i18n.language ?? 'en';
  return language.toLowerCase().startsWith('en');
}

/**
 * Has the on-device model word `facts`, and returns the reply only if it passes the shared vet
 * (no number the facts lack, no medical wording, no greeting, not a list, not too long). Returns null
 * when the model is unavailable or no attempt passes, and the caller keeps its own fixed text.
 *
 * Errors are never logged with their message: they can quote the prompt, which is health data.
 */
export async function writeVettedText(
  facts: SummaryFacts,
  instructions: string,
  options: { maxTokens: number; maxLength: number; signal?: AbortSignal }
): Promise<string | null> {
  const module = OnDeviceNutritionModule;
  if (!module?.writeText || !isOnDeviceTextAvailable() || !isEnglishApp()) {
    return null;
  }
  for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
    // A caller with a deadline stops further attempts once it has passed.
    if (options.signal?.aborted) return null;
    try {
      const reply = await module.writeText(
        facts.prompt,
        instructions,
        options.maxTokens,
        TEMPERATURE
      );
      const vetted = vetSummary(reply, facts, { maxLength: options.maxLength });
      if (vetted.ok) return vetted.text;
      addLog(
        `[On-device text] Reply rejected: ${vetted.rejection.reason}`,
        'DEBUG'
      );
    } catch {
      addLog('[On-device text] The model could not answer', 'DEBUG');
    }
  }
  return null;
}

/**
 * Splits a typed sentence into foods with the on-device model. Every food, amount and unit must be
 * in the sentence (`vetParsedFoodText`); otherwise null, and the caller searches the text as typed.
 */
export async function parseFoodTextOnDevice(
  text: string
): Promise<ParsedFoodTextItem[] | null> {
  const module = OnDeviceNutritionModule;
  if (!module?.parseFoodText || !isOnDeviceTextAvailable()) return null;
  const sentence = text.trim();
  if (sentence.length === 0 || sentence.length > 300) return null;
  try {
    const items = await module.parseFoodText(sentence);
    return vetParsedFoodText(
      sentence,
      items.map((item) => ({
        name: item.name,
        quantity: item.quantity ?? null,
        unit: item.unit ?? null,
      }))
    );
  } catch {
    addLog('[On-device text] Could not split the sentence', 'DEBUG');
    return null;
  }
}
