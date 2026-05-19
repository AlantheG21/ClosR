const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://10.0.2.2:3000';

// ─── Validate Invite Code ─────────────────────────────────────────────────────

export async function validateInvite(code: string) {
  const res = await fetch(`${API_URL}/api/validate-invite`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code: code.trim().toUpperCase() }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? 'Invalid invite code.');
  return data.apartment; // { id, name, units, floors, admin_name }
}

// ─── Register (sends verification code to email) ──────────────────────────────

export async function registerUser(email: string, password: string, inviteCode: string) {
  const res = await fetch(`${API_URL}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: email.trim().toLowerCase(),
      password,                          // backend ignores this at register step
      inviteCode: inviteCode.trim().toUpperCase(),
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? 'Registration failed.');
  return data.message; // "Verification code sent"
}

// ─── Verify Email Code (creates the user) ────────────────────────────────────

export async function verifyEmail(
  email: string,
  code: string,
  password: string,
  inviteCode: string,
  displayName: string,
) {
  const res = await fetch(`${API_URL}/api/auth/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email:       email.trim().toLowerCase(),
      code:        code.trim(),
      password,
      inviteCode:  inviteCode.trim().toUpperCase(),
      displayName: displayName.trim(),
    }),
  });
  const data = await res.json();
  console.log('verifying with', { email, code, password, inviteCode });
  if (!res.ok) throw new Error(data.error ?? 'Verification failed.');
  return data.message; // "User registered successfully"
}

// ─── Forgot Password (sends reset code to email) ─────────────────────────────

export async function forgotPassword(email: string) {
  const res = await fetch(`${API_URL}/api/auth/forgot-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: email.trim().toLowerCase() }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? 'Failed to send reset code.');
  return data.message;
}

// ─── Reset Password ───────────────────────────────────────────────────────────

export async function resetPassword(email: string, code: string, newPassword: string) {
  const res = await fetch(`${API_URL}/api/auth/reset-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: email.trim().toLowerCase(), code: code.trim(), newPassword }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? 'Failed to reset password.');
  return data.message;
}

// ─── Login ────────────────────────────────────────────────────────────────────

export type LoginResponse = {
  token: string;
  role: 'tenant' | 'admin';
  apartment: { name: string | null; units: number | null; floors: number | null };
};

export type UserProfile = {
  id: string;
  email: string;
  display_name: string | null;
  apartment_number: string | null;
  residents_count: number | null;
  interests: string | null;
};

export async function getMe(token: string): Promise<UserProfile> {
  const res = await fetch(`${API_URL}/api/auth/me`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? 'Failed to fetch user.');
  return data;
}

export async function updateProfile(
  token: string,
  profile: Pick<UserProfile, 'display_name' | 'apartment_number' | 'residents_count' | 'interests'>,
): Promise<UserProfile> {
  const res = await fetch(`${API_URL}/api/auth/profile`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(profile),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? 'Failed to update profile.');
  return data;
}

export async function getUserProfile(token: string, userId: string): Promise<UserProfile> {
  const res = await fetch(`${API_URL}/api/auth/users/${userId}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? 'Failed to fetch profile.');
  return data;
}

export async function deleteAccount(token: string): Promise<void> {
  const res = await fetch(`${API_URL}/api/auth/me`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? 'Failed to delete account.');
}

export async function loginUser(email: string, password: string): Promise<LoginResponse> {
  const res = await fetch(`${API_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: email.trim().toLowerCase(),
      password,
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? 'Login failed.');
  return data; // { token, apartment }
}