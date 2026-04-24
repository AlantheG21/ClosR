import { StyleSheet } from 'react-native';

export const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F2F2F7',
    padding: 20
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center'
  },
  header: {
    alignItems: 'center',
    marginVertical: 20
  },
  avatar: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#1A1A1A',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 10
  },
  avatarText: {
    fontSize: 30,
    color: 'white',
    fontWeight: 'bold'
  },
  name: {
    fontSize: 24,
    fontWeight: 'bold'
  },
  details: {
    fontSize: 16,
    color: '#666',
    marginTop: 5
  },
  infoCard: {
    backgroundColor: 'white',
    padding: 20,
    borderRadius: 12
  },
  label: {
    fontSize: 14,
    color: '#999',
    marginBottom: 4,
    marginTop: 10
  },
  value: {
    fontSize: 16,
    color: '#1A1A1A'
  }
});