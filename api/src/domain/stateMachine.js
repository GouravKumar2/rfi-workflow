const TRANSITIONS = Object.freeze({
  DRAFT: Object.freeze({
    submit: {
      role: "CONTRACTOR",
      next: "SUBMITTED"
    }
  }),

  SUBMITTED: Object.freeze({
    schedule: {
      role: "ENGINEER",
      next: "SCHEDULED"
    }
  }),

  SCHEDULED: Object.freeze({
    inspect: {
      role: "ENGINEER",
      next: "INSPECTED"
    }
  }),

  INSPECTED: Object.freeze({
    approve: {
      role: "ENGINEER",
      next: "APPROVED"
    },
    reject: {
      role: "ENGINEER",
      next: "REJECTED"
    },
    partiallyApprove: {
      role: "ENGINEER",
      next: "PARTLY_APPROVED"
    }
  }),

  REJECTED: Object.freeze({
    resubmit: {
      role: "CONTRACTOR",
      next: "SUBMITTED"
    }
  }),

  APPROVED: Object.freeze({}),
  PARTLY_APPROVED: Object.freeze({})
});

/**
 * Validate and execute a state transition.
 * @param {string} currentStatus
 * @param {string} action
 * @param {string} role
 * @returns {string} The next RFI status.
 * @throws {Error} If the transition is invalid or the role is unauthorized.
 */
export function transition(currentStatus, action, role) {
  const allowedTransitions = TRANSITIONS[currentStatus];

  if (!allowedTransitions) {
    const error = new Error(`Unknown RFI status: ${currentStatus}`);
    error.statusCode = 400;
    throw error;
  }

  const rule = allowedTransitions[action];

  if (!rule) {
    const error = new Error(
      `Action '${action}' is not allowed from status '${currentStatus}'`
    );
    error.statusCode = 409;
    throw error;
  }

  if (rule.role !== role) {
    const error = new Error(
      `Role '${role}' cannot perform '${action}'. Required role: '${rule.role}'`
    );
    error.statusCode = 403;
    throw error;
  }

  return rule.next;
}

export { TRANSITIONS };