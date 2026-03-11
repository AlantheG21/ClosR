// =============================================================================
// Community Access Strategies  (Strategy Pattern)
//
// SOLID principles applied:
//   SRP  — each class has one job: decide access rules for its role
//   OCP  — add a new role by adding a new class; existing code is untouched
//   LSP  — every strategy is safely interchangeable via the same interface
//   ISP  — no strategy is forced to implement methods it does not need
//   DIP  — the route handler depends on the strategy interface, not concrete roles
//
// Interface every strategy must satisfy:
//   canJoin(user)    → { allowed: true } | { allowed: false, status, error }
//   buildResponse(user) → object sent back to the client on success
// =============================================================================

class MemberAccessStrategy {
  canJoin(_user) {
    return { allowed: true };
  }

  buildResponse(_user) {
    return { message: 'Joined successfully', access: 'permanent' };
  }
}

class GuestAccessStrategy {
  canJoin(user) {
    const expired = !user.guest_expires_at || new Date() > new Date(user.guest_expires_at);
    if (expired) {
      return { allowed: false, status: 403, error: 'Guest access expired or not granted' };
    }
    return { allowed: true };
  }

  buildResponse(user) {
    return { message: 'Joined successfully', access: 'temporary', expiresAt: user.guest_expires_at };
  }
}

class OutsiderAccessStrategy {
  canJoin(_user) {
    return { allowed: false, status: 403, error: 'Access denied: not a member or valid guest' };
  }

  buildResponse(_user) {
    // Outsiders are never allowed to join, so this is never called.
    // Defined to satisfy the interface (ISP/LSP).
    return {};
  }
}

// -----------------------------------------------------------------------------
// Registry — maps role strings to their strategy instance.
// To support a new role: add one entry here and write one new class above.
// No other file needs to change.
// -----------------------------------------------------------------------------
const accessStrategies = {
  member:   new MemberAccessStrategy(),
  guest:    new GuestAccessStrategy(),
  outsider: new OutsiderAccessStrategy(),
};

// Returns the strategy for a given role, or null if the role is unknown.
function getAccessStrategy(role) {
  return accessStrategies[role] || null;
}

module.exports = { getAccessStrategy };
