import { render } from '@testing-library/react';
import type { MilestonesResponse } from '@workspace/shared';
import { MilestoneToaster } from '@/components/MilestoneToaster';

const mockToast = jest.fn();
const mockMarkSeen = jest.fn();
let mockData: MilestonesResponse | undefined;

jest.mock('react-i18next', () =>
  jest.requireActual('@/tests/mocks/reactI18next')
);
jest.mock('@/hooks/use-toast', () => ({
  toast: (...args: unknown[]) => mockToast(...args),
}));
jest.mock('@/contexts/PreferencesContext', () => ({
  usePreferences: () => ({ distanceUnit: 'km' }),
}));
jest.mock('@/hooks/Milestones/useMilestones', () => ({
  useMilestones: () => ({ data: mockData }),
  useMarkMilestonesSeen: () => ({ mutate: mockMarkSeen }),
}));

const earned = (id: string, at: string) => ({
  id,
  group: 'x',
  earned_at: at,
  value: 1,
  seen: false,
});

const response = (
  ids: string[],
  history: MilestonesResponse['history'] = null
): MilestonesResponse => ({
  earned: [],
  groups: [],
  unseen: ids.map((id, i) => earned(id, `2026-11-30T10:0${i}:00.000Z`)),
  history,
});

beforeEach(() => {
  jest.clearAllMocks();
  mockData = undefined;
});

describe('MilestoneToaster', () => {
  it('shows nothing while there is nothing new', () => {
    mockData = response([]);
    render(<MilestoneToaster />);
    expect(mockToast).not.toHaveBeenCalled();
    expect(mockMarkSeen).not.toHaveBeenCalled();
  });

  it('shows nothing before the milestones load', () => {
    render(<MilestoneToaster />);
    expect(mockToast).not.toHaveBeenCalled();
  });

  it('shows one toast naming the newest first, and marks them seen', () => {
    mockData = response(['first_workout', 'logging_streak_30']);
    render(<MilestoneToaster />);
    expect(mockToast).toHaveBeenCalledTimes(1);
    const toast = mockToast.mock.calls[0][0];
    expect(toast.title).toBe('Milestones earned!');
    expect(toast.description).toBe('30-day logging streak\nFirst workout');
    expect(mockMarkSeen).toHaveBeenCalledWith({
      ids: ['first_workout', 'logging_streak_30'],
      history: undefined,
    });
  });

  it('counts the milestones beyond the first three', () => {
    mockData = response([
      'first_workout',
      'workouts_10',
      'first_5k',
      'first_10k',
    ]);
    render(<MilestoneToaster />);
    expect(mockToast.mock.calls[0][0].description).toContain('and 1 more');
  });

  it('turns past history into one summary, not a toast each', () => {
    mockData = response([], { count: 7, seen: false });
    render(<MilestoneToaster />);
    expect(mockToast).toHaveBeenCalledTimes(1);
    const toast = mockToast.mock.calls[0][0];
    expect(toast.title).toBe('Your milestones');
    expect(toast.description).toContain('already earned 7 milestones');
    expect(mockMarkSeen).toHaveBeenCalledWith({ ids: [], history: true });
  });

  it('does not repeat a toast while the same news is still unmarked', () => {
    mockData = response(['first_workout']);
    const { rerender } = render(<MilestoneToaster />);
    rerender(<MilestoneToaster />);
    expect(mockToast).toHaveBeenCalledTimes(1);
  });
});
