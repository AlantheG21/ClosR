// =============================================================================
// Post Validator  (SRP — this file only validates post input)
//
// OCP: add new rules by adding a new validator function and pushing it into
// the RULES array. The validate() function never needs to change.
// =============================================================================

const EXPIRY_MAP = {
  '1h':     1  * 60 * 60,
  '6h':     6  * 60 * 60,
  '24h':    24 * 60 * 60,
  '48h':    48 * 60 * 60,
  '1month': 30 * 24 * 60 * 60,
};

const DEFAULT_EXPIRY = '24h';

// Each rule is a function: (fields) => string | null
// Returns an error message string, or null if the rule passes.
const RULES = [
  ({ content }) =>
    !content || content.trim().length === 0
      ? 'content is required and cannot be empty'
      : null,

  ({ expiration_option }) =>
    expiration_option !== undefined && !EXPIRY_MAP[expiration_option]
      ? `expiration_option must be one of: ${Object.keys(EXPIRY_MAP).join(', ')}`
      : null,
];

// Returns { valid: true, ttlSeconds: number } or { valid: false, error: string }
export function validate(fields) {
  for (const rule of RULES) {
    const error = rule(fields);
    if (error) return { valid: false, error };
  }

  const option = fields.expiration_option || DEFAULT_EXPIRY;
  return { valid: true, ttlSeconds: EXPIRY_MAP[option] };
}
