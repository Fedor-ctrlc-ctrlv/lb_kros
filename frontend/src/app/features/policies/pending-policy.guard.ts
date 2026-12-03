import { CanDeactivateFn } from '@angular/router';

import type { Policies } from './policies';

export const pendingPolicyGuard: CanDeactivateFn<Policies> =
  (component) => component.canLeave();