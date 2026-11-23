import React from 'react';
import { View, Image, StyleSheet, ViewStyle } from 'react-native';
import { Colors, Shadows } from '../theme/colors';

const LOGO_SOURCE = require('../../assets/logo.png');

interface CompanyLogoProps {
  size?: number;
  elevated?: boolean;
  style?: ViewStyle;
}

export const CompanyLogo: React.FC<CompanyLogoProps> = ({
  size = 48,
  elevated = false,
  style,
}) => {
  const borderRadius = Math.round(size / 2);

  return (
    <View
      style={[
        styles.wrapper,
        {
          width: size,
          height: size,
          borderRadius,
        },
        elevated && styles.elevated,
        style,
      ]}
    >
      <Image
        source={LOGO_SOURCE}
        style={{
          width: size - 4,
          height: size - 4,
          borderRadius: Math.round((size - 4) / 2),
        }}
        resizeMode="contain"
      />
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    backgroundColor: Colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: 'rgba(245, 158, 11, 0.45)',
    overflow: 'hidden',
  },
  elevated: {
    ...Shadows.elevated,
  },
});
