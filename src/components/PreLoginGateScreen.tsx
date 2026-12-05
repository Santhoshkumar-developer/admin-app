import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Linking,
  ActivityIndicator,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { CompanyLogo } from './CompanyLogo';

const PRIMARY_BLUE = '#0F4C97';
const SOFT_BLUE = '#EBF3FF';
const TEXT_DARK = '#0F172A';
const TEXT_MUTED = '#64748B';

export interface PreLoginGateScreenProps {
  mode: 'maintenance' | 'force_update' | 'offline';
  message?: string;
  minVersion?: string;
  updateUrl?: string;
  retrying?: boolean;
  onRetry?: () => void;
}

export function PreLoginGateScreen({
  mode,
  message,
  minVersion,
  updateUrl,
  retrying = false,
  onRetry,
}: PreLoginGateScreenProps) {
  const isMaintenance = mode === 'maintenance';
  const isForceUpdate = mode === 'force_update';

  const title = isMaintenance
    ? 'Scheduled Maintenance'
    : isForceUpdate
      ? 'Update Required'
      : 'No Internet Connection';

  const defaultMessage = isMaintenance
    ? 'We are upgrading our systems to serve you better. Please check back in a few minutes.'
    : isForceUpdate
      ? `A newer version of PackerSolutions Admin (${minVersion ? `v${minVersion}+` : 'latest'}) is required to continue.`
      : 'Please check your Wi-Fi or mobile data connection and try again.';

  const handleUpdatePress = () => {
    if (updateUrl) {
      Linking.openURL(updateUrl).catch(() => {});
    }
  };

  return (
    <View style={styles.container}>
      <StatusBar style="dark" />
      <CompanyLogo size={68} elevated />

      <View style={styles.iconCircle}>
        {isMaintenance ? (
          <MaterialCommunityIcons
            name="wrench-clock"
            size={44}
            color={PRIMARY_BLUE}
          />
        ) : isForceUpdate ? (
          <MaterialCommunityIcons
            name="cellphone-arrow-down"
            size={44}
            color={PRIMARY_BLUE}
          />
        ) : (
          <Ionicons name="cloud-offline-outline" size={44} color={PRIMARY_BLUE} />
        )}
      </View>

      <Text style={styles.title}>{title}</Text>
      <Text style={styles.description}>{message || defaultMessage}</Text>

      <View style={styles.actions}>
        {isForceUpdate ? (
          <TouchableOpacity
            style={styles.primaryBtn}
            onPress={handleUpdatePress}
            activeOpacity={0.85}
          >
            <Ionicons name="download-outline" size={18} color="#FFFFFF" />
            <Text style={styles.primaryBtnText}>Update Now</Text>
          </TouchableOpacity>
        ) : (
          onRetry && (
            <TouchableOpacity
              style={[styles.primaryBtn, retrying && styles.btnDisabled]}
              onPress={onRetry}
              disabled={retrying}
              activeOpacity={0.85}
            >
              {retrying ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <Ionicons name="refresh" size={18} color="#FFFFFF" />
                  <Text style={styles.primaryBtnText}>Retry</Text>
                </>
              )}
            </TouchableOpacity>
          )
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  iconCircle: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: SOFT_BLUE,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 28,
    marginBottom: 22,
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    color: TEXT_DARK,
    textAlign: 'center',
    marginBottom: 10,
  },
  description: {
    fontSize: 15,
    lineHeight: 22,
    color: TEXT_MUTED,
    textAlign: 'center',
    marginBottom: 28,
  },
  actions: {
    width: '100%',
    maxWidth: 280,
  },
  primaryBtn: {
    height: 50,
    borderRadius: 14,
    backgroundColor: PRIMARY_BLUE,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  btnDisabled: {
    opacity: 0.7,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
});
