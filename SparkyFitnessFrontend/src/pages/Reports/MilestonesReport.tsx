import { useEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Trophy } from 'lucide-react';
import {
  MILESTONE_CATEGORIES,
  milestoneGroupById,
  type MilestoneCategory,
  type MilestoneGroupProgressResponse,
} from '@workspace/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { usePreferences } from '@/contexts/PreferencesContext';
import {
  useMarkMilestonesSeen,
  useMilestones,
  useMilestonesAvailable,
} from '@/hooks/Milestones/useMilestones';
import {
  milestoneCategoryTitle,
  milestoneProgressText,
  milestoneTitle,
} from '@/utils/milestoneCopy';

/** Reports > Milestones: what comes next in each group, and what was earned. */
const MilestonesReport = () => {
  const { t, i18n } = useTranslation();
  const { distanceUnit, formatDateInUserTimezone } = usePreferences();
  const available = useMilestonesAvailable();
  const { data, isLoading, isError, refetch } = useMilestones();
  const { mutate: markSeen } = useMarkMilestonesSeen();
  const markedRef = useRef(false);
  const unit = distanceUnit === 'miles' ? 'miles' : 'km';
  const language = i18n.language;

  // What this tab shows as new counts as seen once it has been shown here.
  const newIds = useMemo(
    () => new Set((data?.unseen ?? []).map((item) => item.id)),
    [data?.unseen]
  );
  useEffect(() => {
    if (!available || !data || markedRef.current) return;
    const historyUnseen = data.history !== null && !data.history.seen;
    if (data.unseen.length === 0 && !historyUnseen) return;
    markedRef.current = true;
    markSeen({
      ids: data.unseen.map((item) => item.id),
      history: historyUnseen || undefined,
    });
  }, [available, data, markSeen]);

  const sections = useMemo(() => {
    const byCategory = new Map<
      MilestoneCategory,
      MilestoneGroupProgressResponse[]
    >();
    for (const group of data?.groups ?? []) {
      const category = milestoneGroupById(group.group)?.category;
      if (!category) continue;
      byCategory.set(category, [...(byCategory.get(category) ?? []), group]);
    }
    return MILESTONE_CATEGORIES.filter((c) => byCategory.has(c)).map((c) => ({
      category: c,
      groups: byCategory.get(c) ?? [],
    }));
  }, [data?.groups]);

  // They belong to the account owner: someone acting for them sees a note.
  if (!available) {
    return (
      <p className="text-sm text-muted-foreground" data-testid="milestones-off">
        {t(
          'milestones.ownerOnly',
          'Milestones are only shown to the account owner, on a website where they are turned on.'
        )}
      </p>
    );
  }
  if (isLoading) {
    return (
      <p className="text-sm text-muted-foreground">
        {t('milestones.loading', 'Loading your milestones...')}
      </p>
    );
  }
  if (isError || !data) {
    return (
      <div className="flex items-center gap-3">
        <p className="text-sm text-muted-foreground">
          {t('milestones.loadFailed', 'Could not load your milestones.')}
        </p>
        <Button variant="outline" size="sm" onClick={() => void refetch()}>
          {t('common.retry', 'Retry')}
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-8" data-testid="milestones-report">
      <section className="space-y-4">
        <h2 className="text-lg font-semibold">
          {t('milestones.nextUp', 'Next up')}
        </h2>
        <div className="grid gap-4 md:grid-cols-2">
          {sections.map((section) => (
            <Card key={section.category}>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-semibold uppercase text-muted-foreground">
                  {milestoneCategoryTitle(t, section.category)}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {section.groups.map((group) => {
                  const metric = milestoneGroupById(group.group)?.metric;
                  const progress = milestoneProgressText(
                    t,
                    group,
                    metric,
                    unit,
                    language
                  );
                  return (
                    <div
                      key={group.group}
                      data-testid={`milestone-group-${group.group}`}
                      className="space-y-1"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-sm">
                          {group.next
                            ? milestoneTitle(t, group.next.id, unit, language)
                            : t('milestones.allEarned', 'All earned')}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {t(
                            'milestones.earnedCount',
                            '{{earned}} of {{total}}',
                            {
                              earned: group.earned,
                              total: group.total,
                            }
                          )}
                        </span>
                      </div>
                      <Progress value={Math.round(group.progress * 100)} />
                      {progress ? (
                        <p className="text-xs text-muted-foreground">
                          {progress}
                        </p>
                      ) : null}
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">
          {t('milestones.earned', 'Earned')}
        </h2>
        {data.earned.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {t(
              'milestones.noneYet',
              'Nothing yet. Keep logging and your first milestone will show up here.'
            )}
          </p>
        ) : (
          <ul className="divide-y rounded-lg border">
            {data.earned.map((item) => (
              <li
                key={item.id}
                className="flex items-center gap-3 px-4 py-3"
                data-testid={`milestone-earned-${item.id}`}
              >
                <Trophy className="h-5 w-5 text-amber-500" aria-hidden />
                <div className="flex-1">
                  <div className="text-sm">
                    {milestoneTitle(t, item.id, unit, language)}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {formatDateInUserTimezone(item.earned_at, 'PPP')}
                  </div>
                </div>
                {newIds.has(item.id) ? (
                  <Badge>{t('milestones.new', 'New')}</Badge>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
};

export default MilestonesReport;
