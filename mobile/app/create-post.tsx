/**
 * SC-05: CreatePostScreen
 * Allows a community member to create a post with text and an optional image.
 *
 * ============================================================================
 * BACKEND INTEGRATION NOTES FOR ERIK
 * ============================================================================
 *
 * BASE URL: same as community-list.tsx — use a shared constants file.
 *
 * ALL requests require:
 *   Authorization: Bearer <token>
 *
 * ----------------------------------------------------------------------------
 * 1. CREATING A POST — POST /posts
 * ----------------------------------------------------------------------------
 * Method:  POST
 * Headers: { Authorization: "Bearer <token>" }
 *          Do NOT manually set Content-Type — React Native sets it automatically
 *          to multipart/form-data with the correct boundary when you pass FormData.
 *          Setting it manually will break the upload.
 *
 * Body: FormData — NOT JSON. The backend uses multer to parse multipart uploads.
 *
 * Required fields in FormData:
 *   content        (string)  — the post text, must not be empty or whitespace only
 *   expiresInHours (string)  — one of "1", "6", "24", "48"
 *                              send as a STRING even though it looks like a number;
 *                              FormData fields are always strings.
 *
 * Optional field in FormData:
 *   image          (file)    — jpg or png only, max 5 MB
 *                              field name must be exactly "image"
 *
 * How to build the FormData in React Native:
 *
 *   const body = new FormData();
 *   body.append('content', contentText);
 *   body.append('expiresInHours', selectedHours); // e.g. "24"
 *
 *   // Only append image if the user picked one
 *   if (imageUri) {
 *     body.append('image', {
 *       uri:  imageUri,         // local file URI from expo-image-picker
 *       type: 'image/jpeg',     // or 'image/png' depending on the picked file
 *       name: 'photo.jpg',      // any filename with the correct extension
 *     } as any);
 *   }
 *
 *   fetch(`${BASE_URL}/posts`, {
 *     method:  'POST',
 *     headers: { Authorization: `Bearer ${token}` },
 *     body,
 *   });
 *
 * Success response (201):
 *   {
 *     id:           1,
 *     user_id:      42,
 *     community_id: 3,
 *     content:      "Hello community!",
 *     image_url:    "/uploads/1748000000-photo.jpg",  // null if no image
 *     expires_at:   "2026-03-11T12:00:00.000Z",
 *     created_at:   "2026-03-10T12:00:00.000Z"
 *   }
 *
 * IMPORTANT — image_url is a RELATIVE path, not a full URL.
 * To display the image you must prepend BASE_URL:
 *   <Image source={{ uri: `${BASE_URL}${post.image_url}` }} />
 *
 * Error responses to handle:
 *   400 — { error: "content is required and cannot be empty" }
 *         Show a validation message under the text input before submitting.
 *
 *   400 — { error: "expiresInHours must be one of: 1, 6, 24, 48" }
 *         This should never appear if you use the correct dropdown values,
 *         but handle it defensively.
 *
 *   400 — { error: "Only jpg and png images are allowed" }
 *         Shown when the user picks an unsupported file type.
 *         expo-image-picker can be configured to allow only images, but
 *         the backend will still reject non-jpg/png formats (e.g. gif, webp).
 *         Show an alert: "Only JPG and PNG images are supported."
 *
 *   403 — { error: "You must join a community before posting" }
 *         The user has no community. Navigate them to CommunityListScreen.
 *         This should not normally happen if the app flow is correct, but
 *         handle it as a fallback.
 *
 *   401/403 token errors → redirect to login.
 *
 * ----------------------------------------------------------------------------
 * 2. EXPIRATION TIME SELECTOR
 * ----------------------------------------------------------------------------
 * Show a dropdown or segmented control with exactly these four options:
 *   "1 hour"   → send "1"
 *   "6 hours"  → send "6"
 *   "24 hours" → send "24"
 *   "48 hours" → send "48"
 *
 * The backend rejects any other value with a 400 error.
 *
 * ----------------------------------------------------------------------------
 * 3. IMAGE PICKER
 * ----------------------------------------------------------------------------
 * Use expo-image-picker (already an Expo dependency):
 *   import * as ImagePicker from 'expo-image-picker';
 *
 * Request camera roll permissions before launching the picker.
 * The picked result gives you a local file URI — pass that URI in FormData
 * as shown in section 1 above.
 *
 * Show an image preview (using <Image source={{ uri: imageUri }} />) after
 * the user picks a file, before they submit.
 *
 * The backend enforces a 5 MB file size limit. If the upload is rejected due
 * to size, the server returns a 400. Consider warning the user before upload
 * if the file exceeds 5 MB.
 *
 * ----------------------------------------------------------------------------
 * 4. FETCHING THE COMMUNITY FEED — GET /posts
 * ----------------------------------------------------------------------------
 * Method:  GET
 * Headers: { Authorization: "Bearer <token>" }
 * Body:    none
 *
 * The backend automatically returns only posts for the logged-in user's
 * community and only posts that have NOT expired. No query params needed.
 *
 * Success response (200):
 *   [
 *     {
 *       id:           1,
 *       user_id:      42,
 *       community_id: 3,
 *       content:      "Hello community!",
 *       image_url:    "/uploads/1748000000-photo.jpg",  // null if text-only
 *       expires_at:   "2026-03-11T12:00:00.000Z",
 *       created_at:   "2026-03-10T12:00:00.000Z"
 *     }
 *   ]
 *
 * Posts are ordered newest first (created_at DESC).
 *
 * When rendering: if image_url is not null, display the image using:
 *   <Image source={{ uri: `${BASE_URL}${post.image_url}` }} />
 *
 * Expired posts are already filtered out by the backend — no client-side
 * expiration logic is needed.
 *
 * ----------------------------------------------------------------------------
 * 5. AFTER SUCCESSFUL POST CREATION
 * ----------------------------------------------------------------------------
 * - Navigate back to the community feed screen.
 * - The new post should appear at the top of the feed on the next GET /posts call.
 * - Show a loading indicator while the POST request is in flight (especially
 *   important when an image is being uploaded — it may take a moment).
 * ============================================================================
 */

import React from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView } from 'react-native';
import { useRouter } from 'expo-router';

// TODO Erik: replace with your shared constants file
const BASE_URL = 'http://10.0.2.2:3000';

// TODO Erik: replace with however your team reads the stored JWT
async function getToken(): Promise<string | null> {
  // e.g. return await AsyncStorage.getItem('token');
  return null;
}

const EXPIRY_OPTIONS = [
  { label: '1 hour',   value: '1'  },
  { label: '6 hours',  value: '6'  },
  { label: '24 hours', value: '24' },
  { label: '48 hours', value: '48' },
];

export default function CreatePostScreen() {
  const router = useRouter();

  // TODO Erik: add state for content, selectedExpiry, imageUri, isLoading, error
  // TODO Erik: implement handlePickImage, handleSubmit, and the UI below

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Create a Post</Text>
      {/* TODO Erik: TextInput for content */}
      {/* TODO Erik: expiry time selector (dropdown or segmented control) */}
      {/* TODO Erik: image picker button + preview */}
      {/* TODO Erik: loading indicator while submitting */}
      {/* TODO Erik: Post button that calls handleSubmit */}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16 },
  title:     { fontSize: 22, fontWeight: 'bold', marginBottom: 16 },
});
