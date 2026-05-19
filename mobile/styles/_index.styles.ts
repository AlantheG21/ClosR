import { StyleSheet } from 'react-native';

export const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: '#111',
  },
  container: {
    flex: 1,
    paddingHorizontal: 28,
    paddingTop: 72,
    paddingBottom: 40,
    alignItems: 'center',
  },
  iconWrapper: {
    width: 64,
    height: 64,
    borderRadius: 32,
    borderWidth: 1.5,
    borderColor: '#444',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 48,
  },
  title: {
    color: '#fff',
    fontSize: 26,
    fontWeight: '500',
    textAlign: 'center',
    lineHeight: 34,
    marginBottom: 12,
  },
  subtitle: {
    color: '#888',
    fontSize: 15,
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 48,
  },
  inputSection: {
    width: '100%',
    marginBottom: 12,
  },
  label: {
    color: '#666',
    fontSize: 11,
    letterSpacing: 1,
    marginBottom: 8,
  },
  input: {
    width: '100%',
    backgroundColor: '#1e1e1e',
    borderWidth: 1,
    borderColor: '#333',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 16,
    color: '#fff',
    letterSpacing: 1.5,
  },
  button: {
    width: '100%',
    backgroundColor: '#fff',
    borderRadius: 12,
    paddingVertical: 15,
    alignItems: 'center',
    marginTop: 8,
  },
  buttonDisabled: {
    backgroundColor: '#2a2a2a',
  },
  buttonText: {
    color: '#111',
    fontSize: 15,
    fontWeight: '500',
  },
  buttonTextDisabled: {
    color: '#555',
  },
  error: {
    color: '#ff4444',
    fontSize: 13,
    textAlign: 'center',
    marginBottom: 8,
  },
  footer: {
    color: '#444',
    fontSize: 12,
    marginTop: 24,
  },
});