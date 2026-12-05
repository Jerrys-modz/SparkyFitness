import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from '@/hooks/use-toast';
import { usePreferences } from '@/contexts/PreferencesContext';
import {
  useMarkMilestonesSeen,
  useMilestones,
} from '@/hooks/Milestones/useMilestones';
import { milestoneTitle } from '@/utils/milestoneCopy';

/** Most milestones named in the toast; the rest are counted. */
const MAX_LISTED = 3;

/**
 * Shows one toast for milestones earned since they were last shown, when the
 * website loads, and marks them seen. The first time milestones run, what was
 * already reached in past history is one summary line, not a toast each.
 * Renders nothing; reads nothing while milestones are off or for someone
 * acting for the owner (`useMilestones`).
 */
export function MilestoneToaster() {
  const { t, i18n } = useTranslation();
  const { distanceUnit } = usePreferences();
  const { data } = useMilestones();
  const { mutate: markSeen } = useMarkMilestonesSeen();
  const announcedRef = useRef<string | null>(null);

  useEffect(() => {
    if (!data) return;
    const history = data.history && !data.history.seen ? data.history : null;
    if (data.unseen.length === 0 && !history) return;
    const key = `${data.unseen.map((item) => item.id).join(',')}|${history?.count ?? 0}`;
    if (announcedRef.current === key) return;
    announcedRef.current = key;

    const unit = distanceUnit === 'miles' ? 'miles' : 'km';
    const listed = data.unseen.slice(-MAX_LISTED).reverse();
    const lines = listed.map((item) =>
      milestoneTitle(t, item.id, unit, i18n.language)
    );
    const more = data.unseen.length - listed.length;
    if (more > 0) {
      lines.push(
        t('milestones.celebration.more', {
          defaultValue_one: 'and {{count}} more',
          defaultValue_other: 'and {{count}} more',
          count: more,
        })
      );
    }
    if (history) {
      lines.push(
        t('milestones.celebration.history', {
          defaultValue_one:
            'You had already earned {{count}} milestone before they arrived. See it in Reports.',
          defaultValue_other:
            'You had already earned {{count}} milestones before they arrived. See them all in Reports.',
          count: history.count,
        })
      );
    }
    toast({
      title:
        data.unseen.length > 0
          ? t('milestones.celebration.title', {
              defaultValue_one: 'Milestone earned!',
              defaultValue_other: 'Milestones earned!',
              count: data.unseen.length,
            })
          : t('milestones.celebration.historyTitle', 'Your milestones'),
      description: lines.join('\n'),
    });
    markSeen({
      ids: data.unseen.map((item) => item.id),
      history: history ? true : undefined,
    });
  }, [data, distanceUnit, i18n.language, markSeen, t]);

  return null;
}
