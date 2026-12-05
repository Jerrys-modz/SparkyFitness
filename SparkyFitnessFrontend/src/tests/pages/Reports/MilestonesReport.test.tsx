import { render, screen } from '@testing-library/react';
import type { MilestonesResponse } from '@workspace/shared';
import MilestonesReport from '@/pages/Reports/MilestonesReport';

const mockMarkSeen = jest.fn();
let mockAvailable = true;
let mockState: {
  data?: MilestonesResponse;
  isLoading: boolean;
  isError: boolean;
};

jest.mock('react-i18next', () =>
  jest.requireActual('@/tests/mocks/reactI18next')
);
jest.mock('@/contexts/PreferencesContext', () => ({
  usePreferences: () => ({
    distanceUnit: 'km',
    formatDateInUserTimezone: (d: string) => `on ${d.slice(0, 10)}`,
  }),
}));
jest.mock('@/hooks/Milestones/useMilestones', () => ({
  useMilestonesAvailable: () => mockAvailable,
  useMilestones: () => ({ ...mockState, refetch: jest.fn() }),
  useMarkMilestonesSeen: () => ({ mutate: mockMarkSeen }),
}));

const data: MilestonesResponse = {
  earned: [
    {
      id: 'first_workout',
      group: 'workouts',
      earned_at: '2026-11-30T10:00:00.000Z',
      value: 1,
      seen: false,
    },
  ],
  groups: [
    {
      group: 'logging_streak',
      earned: 1,
      total: 4,
      next: { id: 'logging_streak_30', threshold: 30 },
      value: 12,
      progress: 0.4,
    },
    {
      group: 'challenges_won',
      earned: 1,
      total: 1,
      next: null,
      value: 1,
      progress: 1,
    },
  ],
  unseen: [
    {
      id: 'first_workout',
      group: 'workouts',
      earned_at: '2026-11-30T10:00:00.000Z',
      value: 1,
      seen: false,
    },
  ],
  history: { count: 3, seen: false },
};

beforeEach(() => {
  jest.clearAllMocks();
  mockAvailable = true;
  mockState = { data, isLoading: false, isError: false };
});

describe('MilestonesReport', () => {
  it('shows the next target with progress and the earned list', () => {
    render(<MilestonesReport />);
    const group = screen.getByTestId('milestone-group-logging_streak');
    expect(group.textContent).toContain('30-day logging streak');
    expect(group.textContent).toContain('1 of 4');
    expect(group.textContent).toContain('12 of 30');
    expect(
      screen.getByTestId('milestone-group-challenges_won').textContent
    ).toContain('All earned');
    const row = screen.getByTestId('milestone-earned-first_workout');
    expect(row.textContent).toContain('First workout');
    expect(row.textContent).toContain('on 2026-11-30');
    expect(row.textContent).toContain('New');
  });

  it('marks what it showed as new, and the first-run summary, seen once', () => {
    const { rerender } = render(<MilestonesReport />);
    rerender(<MilestonesReport />);
    expect(mockMarkSeen).toHaveBeenCalledTimes(1);
    expect(mockMarkSeen).toHaveBeenCalledWith({
      ids: ['first_workout'],
      history: true,
    });
  });

  it('says it is for the owner while unavailable, and reads nothing', () => {
    mockAvailable = false;
    render(<MilestonesReport />);
    expect(screen.getByTestId('milestones-off')).toBeTruthy();
    expect(mockMarkSeen).not.toHaveBeenCalled();
  });

  it('offers a retry when the milestones cannot be loaded', () => {
    mockState = { isLoading: false, isError: true };
    render(<MilestonesReport />);
    expect(screen.getByText('Could not load your milestones.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeTruthy();
  });

  it('says so when nothing is earned yet', () => {
    mockState = {
      data: { ...data, earned: [], unseen: [], history: null },
      isLoading: false,
      isError: false,
    };
    render(<MilestonesReport />);
    expect(screen.getByText(/Nothing yet/)).toBeTruthy();
  });
});
