import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Platform,
  StatusBar as RNStatusBar,
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors, Shadows } from '../theme/colors';
import { CompanyLogo } from './CompanyLogo';

interface AppHeaderProps {
  title: string;
  subtitle?: string;
  showBack?: boolean;
  showLogo?: boolean;
  onBackPress?: () => void;
  roleBadge?: string;
  rightElement?: React.ReactNode;
}

export const AppHeader: React.FC<AppHeaderProps> = ({
  title,
  subtitle,
  showBack = false,
  showLogo = true,
  onBackPress,
  roleBadge,
  rightElement,
}) => {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const fallbackStatusBarHeight =
    Platform.OS === 'android' ? RNStatusBar.currentHeight || 32 : 44;
  const topInset = Math.max(insets.top, fallbackStatusBarHeight);

  const handleBack = () => {
    if (onBackPress) {
      onBackPress();
    } else if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)/orders');
    }
  };

  return (
    <View style={[styles.container, { paddingTop: topInset + 14 }]}>
      <View style={styles.innerRow}>
        <View style={styles.leftCluster}>
          {showBack && (
            <TouchableOpacity
              onPress={handleBack}
              style={styles.backButton}
              activeOpacity={0.75}
              accessibilityLabel="Go back"
            >
              <Ionicons
                name="arrow-back"
                size={20}
                color={Colors.textPrimary}
              />
            </TouchableOpacity>
          )}
          {showLogo && <CompanyLogo size={38} />}
          <View style={styles.titleBlock}>
            <Text style={styles.title} numberOfLines={1}>
              {title}
            </Text>
            {subtitle ? (
              <Text style={styles.subtitle} numberOfLines={1}>
                {subtitle}
              </Text>
            ) : null}
          </View>
        </View>

        {roleBadge ? (
          <View style={styles.rolePill}>
            <View style={styles.shieldCircle}>
              <MaterialCommunityIcons
                name="shield-crown"
                size={14}
                color={Colors.bronzeIcon}
              />
            </View>
            <Text style={styles.roleText}>{roleBadge}</Text>
          </View>
        ) : (
          rightElement || null
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: Colors.surface,
    paddingBottom: 14,
    paddingHorizontal: 18,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    ...Shadows.card,
  },
  innerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  leftCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  titleBlock: {
    flex: 1,
  },
  backButton: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: Colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  title: {
    fontSize: 19,
    fontWeight: '800',
    color: Colors.textPrimary,
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 12,
    fontWeight: '500',
    color: Colors.textSecondary,
    marginTop: 2,
  },
  rolePill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.bronzeBadgeBg,
    borderWidth: 1,
    borderColor: Colors.amberBorder,
    borderRadius: 999,
    paddingVertical: 6,
    paddingHorizontal: 10,
    gap: 6,
  },
  shieldCircle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: Colors.amberLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  roleText: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.bronzeBadgeText,
  },
});
