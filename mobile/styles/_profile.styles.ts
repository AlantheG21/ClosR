import { StyleSheet } from 'react-native';

export const styles = StyleSheet.create({
  // The dark, semi-transparent background overlay
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  // The popup tile itself
  tile: {
    width: '100%',
    backgroundColor: '#F2F2F7',
    borderRadius: 24,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 5,
  },
  closeButtonContainer: {
    alignSelf: 'flex-start',
    marginBottom: 5,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center'
  },
  header: {
    alignItems: 'center',
    marginVertical: 15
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
    fontWeight: 'bold',
    textAlign: 'center',
  },
  details: {
    fontSize: 16,
    color: '#666',
    marginTop: 5
  },
  infoCard: {
    backgroundColor: 'white',
    padding: 20,
    borderRadius: 12,
    marginTop: 10,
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