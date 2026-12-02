import { useEffect, useState } from 'react';
import {
  DAILY_BRIEF_INSTRUCTIONS,
  DAILY_BRIEF_MAX_LENGTH,
  dailyBriefFacts,
  type DailyBriefInput,
} from '@workspace/shared';
import { loadDailyBrief, saveDailyBrief } from '../services/dailyBriefCache';
import {
  isOnDeviceTextAvailable,
  writeVettedText,
} from '../services/onDeviceText';
import { useAppPreferencesStore } from '../stores/appPreferencesStore';

/** Readiness, tiles and the summary report one after another on launch; each changes the facts. */
const SETTLE_MS = 1500;

/**
 * The dashboard brief: a sentence about where today stands, worded by Apple's on-device model from
 * numbers worked out in code. Null until a reply has passed the vet for the CURRENT numbers, and
 * whenever the feature is off, unavailable or the day is not today, so a stale or rejected brief
 * never shows. The last accepted brief is kept, so reopening the app shows it at once.
 */
export function useDailyBrief(
  input: DailyBriefInput | null,
  date: string
): string | null {
  const enabled = useAppPreferencesStore((s) => s.onDeviceSummariesEnabled);
  const facts = enabled && input ? dailyBriefFacts(input) : null;
  const prompt = facts?.prompt ?? null;
  const [brief, setBrief] = useState<{ prompt: string; text: string } | null>(
    null
  );

  useEffect(() => {
    if (!facts || !prompt || !isOnDeviceTextAvailable()) return;
    let cancelled = false;
    void (async () => {
      const cached = await loadDailyBrief();
      if (cancelled) return;
      if (cached && cached.prompt === prompt && cached.date === date) {
        setBrief({ prompt, text: cached.text });
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, SETTLE_MS));
      if (cancelled) return;
      const text = await writeVettedText(facts, DAILY_BRIEF_INSTRUCTIONS, {
        maxTokens: 90,
        maxLength: DAILY_BRIEF_MAX_LENGTH,
      });
      if (cancelled || !text) return;
      setBrief({ prompt, text });
      void saveDailyBrief({ date, prompt, text });
    })();
    return () => {
      cancelled = true;
    };
    // `facts` is derived from `prompt`; the prompt is the identity of the numbers.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prompt, date]);

  return brief && brief.prompt === prompt ? brief.text : null;
}
