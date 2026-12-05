import { log } from '../config/logging.js';

/**
 * Best effort after a workout is saved or a fast ends: looks for newly earned
 * milestones without holding up or failing the request. The service is loaded
 * on first use, so the routes that call this do not load its dependencies.
 */
export function refreshMilestonesInBackground(userId: string): void {
  import('./milestoneService.js')
    .then((service) => service.refreshMilestonesInBackground(userId))
    .catch((error: unknown) => {
      log('warn', `Milestone refresh failed for user ${userId}:`, error);
    });
}
