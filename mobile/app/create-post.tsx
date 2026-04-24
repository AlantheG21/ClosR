import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  SafeAreaView,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Image,
  ActivityIndicator,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import CustomButton from '@/components/CustomButton';
import BackButton from '@/components/BackButton';
import { createPost } from '@/frontend_fetch/posts';

const TENANT_EXPIRY_OPTIONS = [
  { label: '1h',     value: '1h'     },
  { label: '6h',     value: '6h'     },
  { label: '24h',    value: '24h'    },
  { label: '48h',    value: '48h'    },
];

const ADMIN_EXPIRY_OPTIONS = [
  ...TENANT_EXPIRY_OPTIONS,
  { label: '1 month', value: '1month' },
];

export default function CreatePostScreen() {
  const { isNotice } = useLocalSearchParams<{ isNotice?: string }>();
  const isAdminNotice = isNotice === 'true';
  const EXPIRY_OPTIONS = isAdminNotice ? ADMIN_EXPIRY_OPTIONS : TENANT_EXPIRY_OPTIONS;

  const [content,          setContent]          = useState('');
  const [expirationOption, setExpirationOption] = useState('24h');
  const [imageUri,         setImageUri]         = useState<string | null>(null);
  const [imageType,        setImageType]        = useState<string>('image/jpeg');
  const [isLoading,        setIsLoading]        = useState(false);
  const [error,            setError]            = useState('');

  const handlePickImage = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setError('Permission to access photos is required.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      quality: 0.8,
    });

    if (!result.canceled && result.assets.length > 0) {
      const asset = result.assets[0];
      setImageUri(asset.uri);
      setImageType(asset.mimeType ?? 'image/jpeg');
      setError('');
    }
  };

  const handleRemoveImage = () => {
    setImageUri(null);
  };

  const handleSubmit = async () => {
    if (!content.trim()) {
      setError('Post cannot be empty.');
      return;
    }

    setIsLoading(true);
    setError('');

    try {
      const token = await AsyncStorage.getItem('token');
      if (!token) {
        router.replace('/sign-in');
        return;
      }

      await createPost(token, content.trim(), expirationOption, imageUri ?? undefined, imageType, isAdminNotice);
      router.back();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not connect to the server.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <Stack.Screen options={{ headerShown: false }} />
      <KeyboardAvoidingView
        style={styles.keyboardView}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
        >
          <BackButton />

          <View style={styles.headerContainer}>
            <Text style={styles.title}>{isAdminNotice ? 'New Notice' : 'New Post'}</Text>
            <Text style={styles.subtitle}>
              {isAdminNotice ? 'Post a notice to all residents' : 'Share something with your building'}
            </Text>
          </View>

          {/* ── Content input ───────────────────────────────────────────── */}
          <Text style={styles.label}>Post</Text>
          <TextInput
            style={[styles.textInput, error ? styles.textInputError : null]}
            placeholder="What's on your mind?"
            placeholderTextColor="#999"
            multiline
            value={content}
            onChangeText={(text) => {
              setContent(text);
              if (error) setError('');
            }}
          />
          {error ? <Text style={styles.errorText}>{error}</Text> : null}

          {/* ── Expiration selector ─────────────────────────────────────── */}
          <Text style={styles.label}>Expires in</Text>
          <View style={styles.expiryRow}>
            {EXPIRY_OPTIONS.map((opt) => {
              const selected = expirationOption === opt.value;
              return (
                <TouchableOpacity
                  key={opt.value}
                  style={[styles.expiryPill, selected && styles.expiryPillSelected]}
                  onPress={() => setExpirationOption(opt.value)}
                  activeOpacity={0.7}
                >
                  <Text style={[styles.expiryPillText, selected && styles.expiryPillTextSelected]}>
                    {opt.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* ── Image picker ────────────────────────────────────────────── */}
          <Text style={styles.label}>Photo (optional)</Text>
          {imageUri ? (
            <View style={styles.previewContainer}>
              <Image source={{ uri: imageUri }} style={styles.preview} />
              <TouchableOpacity style={styles.removeButton} onPress={handleRemoveImage}>
                <Text style={styles.removeButtonText}>✕</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <TouchableOpacity style={styles.imagePicker} onPress={handlePickImage} activeOpacity={0.7}>
              <Text style={styles.imagePickerIcon}>📷</Text>
              <Text style={styles.imagePickerText}>Add a photo</Text>
              <Text style={styles.imagePickerHint}>JPG or PNG, max 5 MB</Text>
            </TouchableOpacity>
          )}

          {/* ── Submit ──────────────────────────────────────────────────── */}
          <View style={styles.buttonWrapper}>
            {isLoading ? (
              <View style={styles.loadingButton}>
                <ActivityIndicator color="#FFFFFF" />
                <Text style={styles.loadingText}>Posting...</Text>
              </View>
            ) : (
              <CustomButton title="Post" onPress={handleSubmit} variant="primary" />
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container:    { flex: 1, backgroundColor: '#FFFFFF' },
  keyboardView: { flex: 1 },
  scroll:       { flex: 1 },
  content:      { paddingHorizontal: 24, paddingTop: 20, paddingBottom: 40 },

  headerContainer: { marginBottom: 40 },
  title:           { fontSize: 36, fontWeight: '800', color: '#1A1A1A', letterSpacing: -1, marginBottom: 8 },
  subtitle:        { fontSize: 16, color: '#666666' },

  label: { fontSize: 14, fontWeight: '600', color: '#1A1A1A', marginBottom: 8 },

  textInput: {
    backgroundColor: '#F2F2F7',
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 14,
    fontSize: 16,
    color: '#1A1A1A',
    height: 120,
    textAlignVertical: 'top',
    marginBottom: 8,
  },
  textInputError: {
    borderWidth: 1,
    borderColor: '#C62828',
  },
  errorText: { color: '#C62828', fontSize: 14, marginBottom: 16, },

  expiryRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 28,
  },
  expiryPill: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#F2F2F7',
    justifyContent: 'center',
    alignItems: 'center',
  },
  expiryPillSelected: {
    backgroundColor: '#000000',
  },
  expiryPillText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#1A1A1A',
  },
  expiryPillTextSelected: {
    color: '#FFFFFF',
  },

  imagePicker: {
    height: 110,
    backgroundColor: '#F2F2F7',
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: '#E5E5EA',
    borderStyle: 'dashed',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 32,
    gap: 4,
  },
  imagePickerIcon: { fontSize: 24 },
  imagePickerText: { fontSize: 15, fontWeight: '600', color: '#1A1A1A' },
  imagePickerHint: { fontSize: 13, color: '#999999' },

  previewContainer: {
    marginBottom: 32,
    borderRadius: 16,
    overflow: 'hidden',
    position: 'relative',
  },
  preview: {
    width: '100%',
    height: 200,
    borderRadius: 16,
    backgroundColor: '#F2F2F7',
  },
  removeButton: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#000000',
    justifyContent: 'center',
    alignItems: 'center',
  },
  removeButtonText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },

  buttonWrapper: { marginTop: 8 },
  loadingButton: {
    width: '100%',
    height: 56,
    borderRadius: 16,
    backgroundColor: '#000000',
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 10,
  },
  loadingText: { color: '#FFFFFF', fontSize: 18, fontWeight: '600' },
});
