// =============================================================================
// Post Validator  (SRP — this file only validates post input)
//
// OCP: add new rules by adding a new validator function and pushing it into
// the RULES array. The validate() function never needs to change.
// =============================================================================

const ALLOWED_EXPIRY_HOURS = new Set([1, 6, 24, 48]);

// Each rule is a function: (fields) => string | null
// Returns an error message string, or null if the rule passes.
const RULES = [
  ({ content }) =>
    !content || content.trim().length === 0
      ? 'content is required and cannot be empty'
      : null,

  ({ expiresInHours }) =>
    !ALLOWED_EXPIRY_HOURS.has(Number(expiresInHours))
      ? `expiresInHours must be one of: ${[...ALLOWED_EXPIRY_HOURS].join(', ')}`
      : null,
];

// Returns { valid: true } or { valid: false, error: string }
function validate(fields) {
  for (const rule of RULES) {
    const error = rule(fields);
    if (error) return { valid: false, error };
  }
  return { valid: true };
}

module.exports = { validate };
