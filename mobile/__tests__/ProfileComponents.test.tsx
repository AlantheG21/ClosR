import React from 'react';
import { render } from '@testing-library/react-native';
import ProfileHeader from '../components/ProfileHeader';
import ProfileInfoCard from '../components/ProfileInfoCard';

describe('Profile Components', () => {

  describe('ProfileHeader', () => {
    it('renders correctly with full data', () => {
      const { getByText } = render(
        <ProfileHeader displayName="Oscar Gucwa" apartmentNumber="101" />
      );

      // Should extract initials correctly
      expect(getByText('OS')).toBeTruthy();
      expect(getByText('Oscar Gucwa')).toBeTruthy();
      expect(getByText('Apt: 101')).toBeTruthy();
    });

    it('renders fallback data when null is provided', () => {
      const { getByText, queryByText } = render(
        <ProfileHeader displayName={null} apartmentNumber={null} />
      );

      // Should show default Resident and ?? initials
      expect(getByText('??')).toBeTruthy();
      expect(getByText('Resident')).toBeTruthy();
      // Should not render the apartment text block at all
      expect(queryByText(/Apt:/)).toBeNull();
    });
  });

  describe('ProfileInfoCard', () => {
    it('renders correctly with full data', () => {
      const { getByText } = render(
        <ProfileInfoCard interests="Coding, Reading" residentsCount={3} />
      );

      expect(getByText('Coding, Reading')).toBeTruthy();
      expect(getByText('3')).toBeTruthy();
    });

    it('renders fallback messages when data is missing', () => {
      const { getByText } = render(
        <ProfileInfoCard interests={null} residentsCount={null} />
      );

      expect(getByText('No interests added yet.')).toBeTruthy();
      expect(getByText('Not specified')).toBeTruthy();
    });
  });
});