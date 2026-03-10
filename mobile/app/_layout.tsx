import { Stack } from 'expo-router';

export default function RootLayout() {
  return (
    <Stack>
      {/* This tells Expo to load the index.tsx file as the first screen */}
      <Stack.Screen name="index" options={{ headerShown: false }} />
    </Stack>
  );
}