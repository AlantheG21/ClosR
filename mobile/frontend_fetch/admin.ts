const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://10.0.2.2:3000';

export type Member = {
  id:               string;
  email:            string;
  display_name:     string | null;
  apartment_number: string | null;
  role:             string;
  created_at:       string;
};

export async function getMembers(token: string): Promise<Member[]> {
  const res = await fetch(`${API_URL}/admin/members`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? 'Failed to fetch members.');
  return data;
}

export async function removeMember(token: string, userId: string): Promise<void> {
  const res = await fetch(`${API_URL}/admin/members/${userId}`, {
    method:  'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? 'Failed to remove member.');
}
