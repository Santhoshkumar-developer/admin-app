declare var process: {
  env: Record<string, string | undefined>;
};

declare var require: (path: string) => any;

declare module '*.png' {
  const value: any;
  export default value;
}

declare module '@expo/vector-icons' {
  import * as React from 'react';
  import { TextProps } from 'react-native';
  export interface IconProps extends TextProps {
    name: string;
    size?: number;
    color?: string;
  }
  export const Ionicons: React.ComponentType<IconProps> & {
    glyphMap: Record<string, number>;
  };
  export const MaterialCommunityIcons: React.ComponentType<IconProps> & {
    glyphMap: Record<string, number>;
  };
}

declare module 'expo-clipboard' {
  export function setStringAsync(text: string): Promise<boolean>;
  export function getStringAsync(): Promise<string>;
}
