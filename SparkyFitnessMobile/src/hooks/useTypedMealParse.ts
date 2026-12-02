import { useEffect, useState } from 'react';
import type { ParsedFoodTextItem } from '@workspace/shared';
import {
  isOnDeviceTextAvailable,
  parseFoodTextOnDevice,
} from '../services/onDeviceText';
import { useAppPreferencesStore } from '../stores/appPreferencesStore';
import { useDebounce } from './useDebounce';

const SETTLE_MS = 700;

/** Only a sentence that lists several foods is worth sending to the model. */
export function looksLikeTypedMeal(text: string): boolean {
  const trimmed = text.trim();
  if (trimmed.split(/\s+/).length < 3) return false;
  return /,|\+|&|\band\b|\bwith\b/i.test(trimmed);
}

/**
 * Splits a typed meal ("two eggs and toast with butter") into foods with the on-device model so each
 * can be searched on its own. Null whenever it is off, unavailable, the text is not a list, the
 * model's answer was not found in the sentence, or it found fewer than two foods; the search then
 * works on the text as typed, exactly as before.
 */
export function useTypedMealParse(text: string): ParsedFoodTextItem[] | null {
  const enabled = useAppPreferencesStore((s) => s.onDeviceFoodTextEnabled);
  const settled = useDebounce(text.trim(), SETTLE_MS);
  const [result, setResult] = useState<{
    text: string;
    items: ParsedFoodTextItem[];
  } | null>(null);

  useEffect(() => {
    if (
      !enabled ||
      !looksLikeTypedMeal(settled) ||
      !isOnDeviceTextAvailable()
    ) {
      return;
    }
    let cancelled = false;
    void parseFoodTextOnDevice(settled).then((items) => {
      if (cancelled) return;
      setResult(items && items.length >= 2 ? { text: settled, items } : null);
    });
    return () => {
      cancelled = true;
    };
  }, [enabled, settled]);

  // Stale as soon as the text moves on from what was parsed. Picking a chip puts that food's name in
  // the box; the other foods stay available until the text becomes something else.
  const current = text.trim();
  if (!enabled || !result) return null;
  const stillRelevant =
    result.text === current ||
    result.items.some((item) => item.name === current);
  return stillRelevant ? result.items : null;
}
