import {
  vetParsedFoodText,
  vetSummary,
  type ParsedFoodTextItem,
  type SummaryFacts,
} from '@workspace/shared';
import OnDeviceNutritionModule from '../../modules/on-device-nutrition';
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
 * Has the on-device model word `facts`, and returns the reply only if it passes the shared vet
 * (no number the facts lack, no medical wording, no greeting, not a list, not too long). Returns null
 * when the model is unavailable or no attempt passes, and the caller keeps its own fixed text.
 *
 * Errors are never logged with their message: they can quote the prompt, which is health data.
 */
export async function writeVettedText(
  facts: SummaryFacts,
  instructions: string,
  options: { maxTokens: number; maxLength: number }
): Promise<string | null> {
  const module = OnDeviceNutritionModule;
  if (!module?.writeText || !isOnDeviceTextAvailable()) return null;
  for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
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
