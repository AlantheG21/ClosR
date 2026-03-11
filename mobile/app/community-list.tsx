/**
 * SC-03: CommunityListScreen
 * Allows a logged-in user to browse available communities and join one.
 *
 * ============================================================================
 * BACKEND INTEGRATION NOTES FOR ERIK
 * ============================================================================
 *
 * BASE URL: whatever the team agrees on (e.g. http://10.0.2.2:3000 for Android
 * emulator talking to localhost, or your deployed server URL).
 * Store it in a shared constants file so it is easy to change.
 *
 * ALL requests to the backend require an Authorization header:
 *   Authorization: Bearer <token>
 * The token comes from Oscar's login endpoint. Store it in AsyncStorage after
 * login and read it here before making any fetch call.
 *
 * ----------------------------------------------------------------------------
 * 1. FETCHING THE COMMUNITY LIST — GET /communities
 * ----------------------------------------------------------------------------
 * Method:  GET
 * Headers: { Authorization: "Bearer <token>" }
 * Body:    none
 *
 * Success response (200):
 *   [
 *     { id: 1, name: "Austin Neighbors",    description: "...", created_at: "..." },
 *     { id: 2, name: "San Marcos Local",    description: "...", created_at: "..." },
 *     { id: 3, name: "Kyle & Buda Connect", description: "...", created_at: "..." }
 *   ]
 *
 * Note: `id` is a NUMBER (PostgreSQL integer), not a string.
 * Use it directly in the join URL: `/communities/${community.id}/join`
 *
 * Error responses to handle:
 *   401 — token missing or malformed   → redirect user to login screen
 *   403 — token expired                → redirect user to login screen
 *   500 — server error                 → show a generic "Something went wrong" message
 *
 * ----------------------------------------------------------------------------
 * 2. JOINING A COMMUNITY — POST /communities/:id/join
 * ----------------------------------------------------------------------------
 * Method:  POST
 * URL:     /communities/<community.id>/join   (id is the number from the list)
 * Headers: { Authorization: "Bearer <token>" }
 * Body:    none — the backend reads the user identity from the JWT, no body needed
 *
 * Success responses (200):
 *   Permanent member:
 *     { message: "Joined successfully", access: "permanent" }
 *
 *   Temporary guest (access expires):
 *     { message: "Joined successfully", access: "temporary", expiresAt: "ISO date string" }
 *   → If access is "temporary", consider showing the expiry date to the user
 *     so they know when their guest window closes.
 *
 * Error responses to handle:
 *   400 — { error: "You are already a member of a community" }
 *         User is already in a community. Show a toast/alert and do NOT let
 *         them join again. You may want to skip showing this screen entirely
 *         if the user already has a community stored in AsyncStorage.
 *
 *   403 — { error: "Access denied: not a member or valid guest" }
 *         OR { error: "Guest access expired or not granted" }
 *         The user's role does not allow joining. Show an appropriate message.
 *
 *   404 — { error: "Community not found" }
 *         Stale community ID — refresh the community list.
 *
 *   401/403 token errors → redirect to login.
 *
 * ----------------------------------------------------------------------------
 * 3. AFTER A SUCCESSFUL JOIN
 * ----------------------------------------------------------------------------
 * - Save the joined community info (id, name, access, expiresAt) to AsyncStorage
 *   so other screens (feed, create post) know which community the user is in.
 * - Navigate the user to the community feed / home screen.
 * - Do NOT allow the user to navigate back to this screen once they have joined
 *   (use router.replace instead of router.push so the back button skips it).
 *
 * ----------------------------------------------------------------------------
 * 4. GUARDING THIS SCREEN
 * ----------------------------------------------------------------------------
 * - If the user already has a community saved in AsyncStorage, skip this screen
 *   entirely and navigate directly to the feed.
 * - This screen should only be shown once, right after the user first logs in.
 * ============================================================================
 */

import React from 'react';
import { View, Text, FlatList, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import { useRouter } from 'expo-router';

// TODO Erik: replace with your shared constants file
const BASE_URL = 'http://10.0.2.2:3000';

// TODO Erik: replace with however your team reads the stored JWT
async function getToken(): Promise<string | null> {
  // e.g. return await AsyncStorage.getItem('token');
  return null;
}

type Community = {
  id: number;
  name: string;
  description: string;
  created_at: string;
};

export default function CommunityListScreen() {
  const router = useRouter();

  // TODO Erik: implement fetchCommunities, handleJoin, and the UI below

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Choose Your Community</Text>
      {/* TODO Erik: render community cards here with a Join button on each */}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16 },
  title:     { fontSize: 22, fontWeight: 'bold', marginBottom: 16 },
});
