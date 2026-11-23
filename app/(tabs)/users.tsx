import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Switch,
  Modal,
  Platform,
  StatusBar as RNStatusBar,
} from 'react-native';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import Constants from 'expo-constants';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useAdminStore } from '../../src/store/adminStore';
import { Colors, Shadows } from '../../src/theme/colors';
import { CompanyLogo } from '../../src/components/CompanyLogo';
import { LoadingDots } from '../../src/components/LoadingDots';

const ACCOUNT_SETTINGS_STORAGE_KEY = '@packersolutions_account_settings_v1';

type MenuSectionKey =
  | 'personal'
  | 'business'
  | 'security'
  | 'notifications'
  | 'about';

interface BusinessDetailsState {
  businessName: string;
  logoLabel: string;
  address: string;
  gstin: string;
}

interface NotificationPrefsState {
  bookingAlerts: boolean;
  partnerAlerts: boolean;
  deliveryAlerts: boolean;
}

interface LoginActivityItem {
  id: string;
  device: string;
  location: string;
  time: string;
  isCurrent?: boolean;
}

const DEFAULT_BUSINESS_DETAILS: BusinessDetailsState = {
  businessName: 'PackerSolutions Logistics Pvt. Ltd.',
  logoLabel: 'packersolutions-logo.png',
  address: 'Plot 42, Logistics Park, Sector 18, Gurugram, Haryana 122015',
  gstin: '06AABCP1234F1Z5',
};

const DEFAULT_NOTIFICATION_PREFS: NotificationPrefsState = {
  bookingAlerts: true,
  partnerAlerts: true,
  deliveryAlerts: true,
};

const INITIAL_LOGIN_ACTIVITY: LoginActivityItem[] = [
  {
    id: 'sess-1',
    device: Platform.OS === 'ios' ? 'iPhone • Admin App' : 'Android • Admin App',
    location: 'Gurugram, IN • Current Device',
    time: 'Active now',
    isCurrent: true,
  },
  {
    id: 'sess-2',
    device: 'Chrome on Windows • Web Console',
    location: 'New Delhi, IN',
    time: 'Yesterday, 06:42 PM',
  },
  {
    id: 'sess-3',
    device: 'Android • Admin App',
    location: 'Noida, IN',
    time: '3 days ago, 11:15 AM',
  },
];

/**
 * Tab 5 - Account & Settings Screen
 */
export default function AccountScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const topInset = Math.max(
    insets.top,
    Platform.OS === 'android' ? RNStatusBar.currentHeight || 32 : 44
  );

  const currentAdmin = useAdminStore(state => state.currentAdmin);
  const updateAdminUser = useAdminStore(state => state.updateAdminUser);
  const accountSettings = useAdminStore(state => state.accountSettings);
  const saveAccountSettings = useAdminStore(state => state.saveAccountSettings);
  const logout = useAdminStore(state => state.logout);

  const [expandedSection, setExpandedSection] =
    useState<MenuSectionKey | null>('personal');
  const [feedbackBanner, setFeedbackBanner] = useState<string | null>(null);

  // 1. Personal Details
  const [fullName, setFullName] = useState(currentAdmin.name);
  const [mobile, setMobile] = useState(currentAdmin.mobile);
  const [email, setEmail] = useState(currentAdmin.email);

  // 2. Business Details
  const [business, setBusiness] = useState<BusinessDetailsState>(
    DEFAULT_BUSINESS_DETAILS
  );

  // 3. Security
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showChangePassword, setShowChangePassword] = useState(false);
  const [showLoginActivity, setShowLoginActivity] = useState(false);
  const [loginActivity, setLoginActivity] = useState<LoginActivityItem[]>(
    INITIAL_LOGIN_ACTIVITY
  );

  // 4. Notifications
  const [notifications, setNotifications] = useState<NotificationPrefsState>(
    DEFAULT_NOTIFICATION_PREFS
  );

  // 5. About App Modals
  const [legalModal, setLegalModal] = useState<'privacy' | 'terms' | null>(null);

  const appVersion = Constants.expoConfig?.version || '2.43.0';

  useEffect(() => {
    setFullName(currentAdmin.name);
    setMobile(currentAdmin.mobile);
    setEmail(currentAdmin.email);
  }, [currentAdmin.admin_id, currentAdmin.name, currentAdmin.mobile, currentAdmin.email]);

  useEffect(() => {
    const loadSettings = async () => {
      try {
        const raw = await AsyncStorage.getItem(ACCOUNT_SETTINGS_STORAGE_KEY);
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (parsed.business) {
          setBusiness({ ...DEFAULT_BUSINESS_DETAILS, ...parsed.business });
        }
        if (parsed.notifications) {
          setNotifications({
            ...DEFAULT_NOTIFICATION_PREFS,
            ...parsed.notifications,
          });
        }
      } catch {
        // Ignore storage read errors and keep defaults
      }
    };
    loadSettings();
  }, []);

  useEffect(() => {
    setBusiness({
      businessName: accountSettings.businessName || DEFAULT_BUSINESS_DETAILS.businessName,
      logoLabel: accountSettings.logoLabel || DEFAULT_BUSINESS_DETAILS.logoLabel,
      address: accountSettings.address || DEFAULT_BUSINESS_DETAILS.address,
      gstin: accountSettings.gstin || '',
    });
    setNotifications({
      bookingAlerts: accountSettings.bookingAlerts,
      partnerAlerts: accountSettings.partnerAlerts,
      deliveryAlerts: accountSettings.deliveryAlerts,
    });
  }, [accountSettings]);

  const persistAccountSettings = async (
    nextBusiness: BusinessDetailsState,
    nextNotifications: NotificationPrefsState
  ) => {
    try {
      await AsyncStorage.setItem(
        ACCOUNT_SETTINGS_STORAGE_KEY,
        JSON.stringify({
          business: nextBusiness,
          notifications: nextNotifications,
        })
      );
    } catch {
      // Ignore storage write errors
    }

    await saveAccountSettings({
      businessName: nextBusiness.businessName,
      logoLabel: nextBusiness.logoLabel,
      address: nextBusiness.address,
      gstin: nextBusiness.gstin,
      bookingAlerts: nextNotifications.bookingAlerts,
      partnerAlerts: nextNotifications.partnerAlerts,
      deliveryAlerts: nextNotifications.deliveryAlerts,
    });
  };

  const showFeedback = (message: string) => {
    setFeedbackBanner(message);
    setTimeout(() => {
      setFeedbackBanner(prev => (prev === message ? null : prev));
    }, 3500);
  };

  const toggleSection = (key: MenuSectionKey) => {
    setExpandedSection(prev => (prev === key ? null : key));
  };

  const [savingSection, setSavingSection] = useState<'personal' | 'business' | null>(null);

  const handleSavePersonalDetails = async () => {
    if (savingSection) return;
    const cleanedMobile = mobile.replace(/\D/g, '');
    if (!fullName.trim() || !email.trim() || cleanedMobile.length !== 10) {
      showFeedback(
        'Please enter a valid Full Name, Email, and 10-digit Mobile number.'
      );
      return;
    }
    setSavingSection('personal');
    try {
      await updateAdminUser(currentAdmin.admin_id, {
        name: fullName.trim(),
        email: email.trim(),
        mobile: cleanedMobile,
      });
      showFeedback('Personal details updated successfully.');
    } finally {
      setSavingSection(null);
    }
  };

  const handleSaveBusinessDetails = async () => {
    if (savingSection) return;
    if (!business.businessName.trim() || !business.address.trim()) {
      showFeedback('Please enter Business Name and Address.');
      return;
    }
    const normalizedGstin = business.gstin.trim().toUpperCase();
    if (normalizedGstin && normalizedGstin.length !== 15) {
      showFeedback('GSTIN must be 15 characters long.');
      return;
    }
    const updated: BusinessDetailsState = {
      ...business,
      businessName: business.businessName.trim(),
      address: business.address.trim(),
      gstin: normalizedGstin,
    };
    setSavingSection('business');
    try {
      setBusiness(updated);
      await persistAccountSettings(updated, notifications);
      showFeedback('Business details saved successfully.');
    } finally {
      setSavingSection(null);
    }
  };

  const handleChangePassword = () => {
    if (!currentPassword.trim() || !newPassword.trim()) {
      showFeedback('Please fill in your current and new password.');
      return;
    }
    if (newPassword.length < 6) {
      showFeedback('New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      showFeedback('New password and confirm password do not match.');
      return;
    }
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setShowChangePassword(false);
    showFeedback('Password updated successfully.');
  };

  const handleRevokeOtherSessions = () => {
    setLoginActivity(prev => prev.filter(item => item.isCurrent));
    showFeedback('Signed out from all other devices.');
  };

  const handleToggleNotification = async (
    key: keyof NotificationPrefsState,
    value: boolean
  ) => {
    const updated = { ...notifications, [key]: value };
    setNotifications(updated);
    await persistAccountSettings(business, updated);
  };

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />
      <View style={[styles.heroHeader, { paddingTop: topInset + 14 }]}>
        <View style={styles.topHeaderRow}>
          <View style={styles.brandRow}>
            <CompanyLogo size={46} elevated />
            <View>
              <Text style={styles.greetingSub}>ACCOUNT & SETTINGS</Text>
              <Text style={styles.headerTitle}>Account</Text>
            </View>
          </View>

          <TouchableOpacity
            style={styles.logoutBtn}
            onPress={async () => {
              await logout();
              router.replace('/login');
            }}
          >
            <Ionicons name="log-out-outline" size={16} color={Colors.white} />
            <Text style={styles.logoutText}>Sign Out</Text>
          </TouchableOpacity>
        </View>

        {/* Active Signed-In Account Summary Card */}
        <View style={styles.activeAdminCard}>
          <View style={{ flex: 1 }}>
            <Text style={styles.activeAdminLabel}>SIGNED-IN ACCOUNT</Text>
            <Text style={styles.activeAdminName}>
              {currentAdmin.name} ({currentAdmin.admin_id})
            </Text>
            <Text style={styles.activeAdminSub}>
              {currentAdmin.email} • +91 {currentAdmin.mobile}
            </Text>
          </View>
          <View style={styles.activeRoleBadge}>
            <MaterialCommunityIcons
              name="shield-account"
              size={14}
              color={Colors.navyDeep}
            />
            <Text style={styles.activeRoleText}>{currentAdmin.role}</Text>
          </View>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {feedbackBanner && (
          <View style={styles.feedbackBanner}>
            <Ionicons
              name="information-circle"
              size={18}
              color={Colors.brandBlue}
            />
            <Text style={styles.feedbackText}>{feedbackBanner}</Text>
          </View>
        )}

        {/* 1. Personal Details */}
        <View style={styles.menuCard}>
          <TouchableOpacity
            style={styles.menuHeader}
            activeOpacity={0.75}
            onPress={() => toggleSection('personal')}
          >
            <View style={[styles.menuIconBox, { backgroundColor: Colors.brandBlueLight }]}>
              <Ionicons name="person-outline" size={20} color={Colors.brandBlue} />
            </View>
            <View style={styles.menuHeaderText}>
              <Text style={styles.menuTitle}>Personal Details</Text>
              <Text style={styles.menuSubtitle}>
                Full name, mobile, email
              </Text>
            </View>
            <Ionicons
              name={expandedSection === 'personal' ? 'chevron-up' : 'chevron-down'}
              size={20}
              color={Colors.textMuted}
            />
          </TouchableOpacity>

          {expandedSection === 'personal' && (
            <View style={styles.menuBody}>
              <Text style={styles.label}>FULL NAME</Text>
              <TextInput
                style={styles.input}
                value={fullName}
                onChangeText={setFullName}
                placeholder="Enter full name"
                placeholderTextColor={Colors.textMuted}
              />

              <Text style={styles.label}>MOBILE NUMBER</Text>
              <TextInput
                style={styles.input}
                value={mobile}
                onChangeText={t => setMobile(t.replace(/\D/g, ''))}
                placeholder="10-digit mobile number"
                placeholderTextColor={Colors.textMuted}
                keyboardType="phone-pad"
                maxLength={10}
              />

              <Text style={styles.label}>EMAIL ADDRESS</Text>
              <TextInput
                style={styles.input}
                value={email}
                onChangeText={setEmail}
                placeholder="Enter email address"
                placeholderTextColor={Colors.textMuted}
                autoCapitalize="none"
                keyboardType="email-address"
              />

              <TouchableOpacity
                style={[styles.primaryBtn, savingSection === 'personal' && { opacity: 0.75 }]}
                onPress={handleSavePersonalDetails}
                disabled={savingSection !== null}
              >
                {savingSection === 'personal' ? (
                  <LoadingDots color="#FFFFFF" />
                ) : (
                  <Text style={styles.primaryBtnText}>Save Personal Details</Text>
                )}
              </TouchableOpacity>
            </View>
          )}
        </View>

        {/* 2. Business Details */}
        <View style={styles.menuCard}>
          <TouchableOpacity
            style={styles.menuHeader}
            activeOpacity={0.75}
            onPress={() => toggleSection('business')}
          >
            <View style={[styles.menuIconBox, { backgroundColor: Colors.amberLight }]}>
              <MaterialCommunityIcons
                name="domain"
                size={20}
                color={Colors.amberDark}
              />
            </View>
            <View style={styles.menuHeaderText}>
              <Text style={styles.menuTitle}>Business Details</Text>
              <Text style={styles.menuSubtitle}>
                Business name, logo, address, GSTIN
              </Text>
            </View>
            <Ionicons
              name={expandedSection === 'business' ? 'chevron-up' : 'chevron-down'}
              size={20}
              color={Colors.textMuted}
            />
          </TouchableOpacity>

          {expandedSection === 'business' && (
            <View style={styles.menuBody}>
              <Text style={styles.label}>BUSINESS LOGO</Text>
              <View style={styles.logoRow}>
                <CompanyLogo size={48} elevated />
                <View style={{ flex: 1 }}>
                  <Text style={styles.logoFileName}>{business.logoLabel}</Text>
                  <Text style={styles.logoHint}>
                    Displayed on invoices & dispatch headers
                  </Text>
                </View>
                <TouchableOpacity
                  style={styles.secondaryChipBtn}
                  onPress={() => {
                    const nextLabel =
                      business.logoLabel === 'packersolutions-logo.png'
                        ? 'packersolutions-brand-hd.png'
                        : 'packersolutions-logo.png';
                    setBusiness(prev => ({ ...prev, logoLabel: nextLabel }));
                    showFeedback(`Logo updated to ${nextLabel}`);
                  }}
                >
                  <Ionicons name="image-outline" size={14} color={Colors.brandBlue} />
                  <Text style={styles.secondaryChipBtnText}>Change</Text>
                </TouchableOpacity>
              </View>

              <Text style={styles.label}>BUSINESS NAME</Text>
              <TextInput
                style={styles.input}
                value={business.businessName}
                onChangeText={t =>
                  setBusiness(prev => ({ ...prev, businessName: t }))
                }
                placeholder="Enter business name"
                placeholderTextColor={Colors.textMuted}
              />

              <Text style={styles.label}>BUSINESS ADDRESS</Text>
              <TextInput
                style={[styles.input, styles.multilineInput]}
                value={business.address}
                onChangeText={t => setBusiness(prev => ({ ...prev, address: t }))}
                placeholder="Enter registered business address"
                placeholderTextColor={Colors.textMuted}
                multiline
                numberOfLines={3}
              />

              <Text style={styles.label}>GSTIN</Text>
              <TextInput
                style={styles.input}
                value={business.gstin}
                onChangeText={t =>
                  setBusiness(prev => ({ ...prev, gstin: t.toUpperCase() }))
                }
                placeholder="15-character GSTIN"
                placeholderTextColor={Colors.textMuted}
                autoCapitalize="characters"
                maxLength={15}
              />

              <TouchableOpacity
                style={[styles.primaryBtn, savingSection === 'business' && { opacity: 0.75 }]}
                onPress={handleSaveBusinessDetails}
                disabled={savingSection !== null}
              >
                {savingSection === 'business' ? (
                  <LoadingDots color="#FFFFFF" />
                ) : (
                  <Text style={styles.primaryBtnText}>Save Business Details</Text>
                )}
              </TouchableOpacity>
            </View>
          )}
        </View>

        {/* 3. Security */}
        <View style={styles.menuCard}>
          <TouchableOpacity
            style={styles.menuHeader}
            activeOpacity={0.75}
            onPress={() => toggleSection('security')}
          >
            <View style={[styles.menuIconBox, { backgroundColor: Colors.emeraldLight }]}>
              <MaterialCommunityIcons
                name="shield-lock-outline"
                size={20}
                color={Colors.emeraldDark}
              />
            </View>
            <View style={styles.menuHeaderText}>
              <Text style={styles.menuTitle}>Security</Text>
              <Text style={styles.menuSubtitle}>
                Change password, login activity
              </Text>
            </View>
            <Ionicons
              name={expandedSection === 'security' ? 'chevron-up' : 'chevron-down'}
              size={20}
              color={Colors.textMuted}
            />
          </TouchableOpacity>

          {expandedSection === 'security' && (
            <View style={styles.menuBody}>
              {/* Change Password Sub-item */}
              <TouchableOpacity
                style={styles.subActionRow}
                onPress={() => setShowChangePassword(prev => !prev)}
              >
                <View style={styles.subActionLeft}>
                  <Ionicons
                    name="key-outline"
                    size={18}
                    color={Colors.brandBlue}
                  />
                  <View>
                    <Text style={styles.subActionTitle}>Change Password</Text>
                    <Text style={styles.subActionDesc}>
                      Update your account login password
                    </Text>
                  </View>
                </View>
                <Ionicons
                  name={showChangePassword ? 'chevron-up' : 'chevron-forward'}
                  size={18}
                  color={Colors.textMuted}
                />
              </TouchableOpacity>

              {showChangePassword && (
                <View style={styles.nestedBox}>
                  <Text style={styles.label}>CURRENT PASSWORD</Text>
                  <TextInput
                    style={styles.input}
                    value={currentPassword}
                    onChangeText={setCurrentPassword}
                    placeholder="Enter current password"
                    placeholderTextColor={Colors.textMuted}
                    secureTextEntry
                  />

                  <Text style={styles.label}>NEW PASSWORD</Text>
                  <TextInput
                    style={styles.input}
                    value={newPassword}
                    onChangeText={setNewPassword}
                    placeholder="Minimum 6 characters"
                    placeholderTextColor={Colors.textMuted}
                    secureTextEntry
                  />

                  <Text style={styles.label}>CONFIRM NEW PASSWORD</Text>
                  <TextInput
                    style={styles.input}
                    value={confirmPassword}
                    onChangeText={setConfirmPassword}
                    placeholder="Re-enter new password"
                    placeholderTextColor={Colors.textMuted}
                    secureTextEntry
                  />

                  <TouchableOpacity
                    style={styles.primaryBtn}
                    onPress={handleChangePassword}
                  >
                    <Text style={styles.primaryBtnText}>Update Password</Text>
                  </TouchableOpacity>
                </View>
              )}

              <View style={styles.divider} />

              {/* Login Activity Sub-item */}
              <TouchableOpacity
                style={styles.subActionRow}
                onPress={() => setShowLoginActivity(prev => !prev)}
              >
                <View style={styles.subActionLeft}>
                  <MaterialCommunityIcons
                    name="history"
                    size={18}
                    color={Colors.indigoAccent}
                  />
                  <View>
                    <Text style={styles.subActionTitle}>Login Activity</Text>
                    <Text style={styles.subActionDesc}>
                      {loginActivity.length} active or recent session
                      {loginActivity.length === 1 ? '' : 's'}
                    </Text>
                  </View>
                </View>
                <Ionicons
                  name={showLoginActivity ? 'chevron-up' : 'chevron-forward'}
                  size={18}
                  color={Colors.textMuted}
                />
              </TouchableOpacity>

              {showLoginActivity && (
                <View style={styles.nestedBox}>
                  {loginActivity.map(session => (
                    <View key={session.id} style={styles.sessionRow}>
                      <View style={{ flex: 1 }}>
                        <View style={styles.sessionTitleRow}>
                          <Text style={styles.sessionDevice}>
                            {session.device}
                          </Text>
                          {session.isCurrent && (
                            <View style={styles.currentSessionPill}>
                              <Text style={styles.currentSessionPillText}>
                                Current
                              </Text>
                            </View>
                          )}
                        </View>
                        <Text style={styles.sessionMeta}>
                          {session.location} • {session.time}
                        </Text>
                      </View>
                    </View>
                  ))}

                  {loginActivity.length > 1 && (
                    <TouchableOpacity
                      style={styles.dangerOutlineBtn}
                      onPress={handleRevokeOtherSessions}
                    >
                      <Text style={styles.dangerOutlineBtnText}>
                        Sign Out Other Sessions
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
              )}
            </View>
          )}
        </View>

        {/* 4. Notifications */}
        <View style={styles.menuCard}>
          <TouchableOpacity
            style={styles.menuHeader}
            activeOpacity={0.75}
            onPress={() => toggleSection('notifications')}
          >
            <View style={[styles.menuIconBox, { backgroundColor: Colors.purpleLight }]}>
              <Ionicons
                name="notifications-outline"
                size={20}
                color={Colors.purpleAdmin}
              />
            </View>
            <View style={styles.menuHeaderText}>
              <Text style={styles.menuTitle}>Notifications</Text>
              <Text style={styles.menuSubtitle}>
                Booking alerts, partner alerts, delivery alerts
              </Text>
            </View>
            <Ionicons
              name={
                expandedSection === 'notifications'
                  ? 'chevron-up'
                  : 'chevron-down'
              }
              size={20}
              color={Colors.textMuted}
            />
          </TouchableOpacity>

          {expandedSection === 'notifications' && (
            <View style={styles.menuBody}>
              <View style={styles.toggleRow}>
                <View style={{ flex: 1, paddingRight: 12 }}>
                  <Text style={styles.toggleTitle}>Booking Alerts</Text>
                  <Text style={styles.toggleDesc}>
                    New bookings, modifications, and cancellations
                  </Text>
                </View>
                <Switch
                  value={notifications.bookingAlerts}
                  onValueChange={v => handleToggleNotification('bookingAlerts', v)}
                  trackColor={{ false: Colors.border, true: Colors.brandBlueSoft }}
                  thumbColor={
                    notifications.bookingAlerts ? Colors.brandBlue : Colors.textMuted
                  }
                />
              </View>

              <View style={styles.divider} />

              <View style={styles.toggleRow}>
                <View style={{ flex: 1, paddingRight: 12 }}>
                  <Text style={styles.toggleTitle}>Partner Alerts</Text>
                  <Text style={styles.toggleDesc}>
                    Partner onboarding, KYC updates, and wallet events
                  </Text>
                </View>
                <Switch
                  value={notifications.partnerAlerts}
                  onValueChange={v => handleToggleNotification('partnerAlerts', v)}
                  trackColor={{ false: Colors.border, true: Colors.brandBlueSoft }}
                  thumbColor={
                    notifications.partnerAlerts ? Colors.brandBlue : Colors.textMuted
                  }
                />
              </View>

              <View style={styles.divider} />

              <View style={styles.toggleRow}>
                <View style={{ flex: 1, paddingRight: 12 }}>
                  <Text style={styles.toggleTitle}>Delivery Alerts</Text>
                  <Text style={styles.toggleDesc}>
                    Dispatch milestones, transit delays, and completed drops
                  </Text>
                </View>
                <Switch
                  value={notifications.deliveryAlerts}
                  onValueChange={v =>
                    handleToggleNotification('deliveryAlerts', v)
                  }
                  trackColor={{ false: Colors.border, true: Colors.brandBlueSoft }}
                  thumbColor={
                    notifications.deliveryAlerts
                      ? Colors.brandBlue
                      : Colors.textMuted
                  }
                />
              </View>
            </View>
          )}
        </View>

        {/* 5. About App */}
        <View style={styles.menuCard}>
          <TouchableOpacity
            style={styles.menuHeader}
            activeOpacity={0.75}
            onPress={() => toggleSection('about')}
          >
            <View style={[styles.menuIconBox, { backgroundColor: Colors.surfaceMuted }]}>
              <Ionicons
                name="information-circle-outline"
                size={20}
                color={Colors.navyDeep}
              />
            </View>
            <View style={styles.menuHeaderText}>
              <Text style={styles.menuTitle}>About App</Text>
              <Text style={styles.menuSubtitle}>
                App version, privacy policy, terms
              </Text>
            </View>
            <Ionicons
              name={expandedSection === 'about' ? 'chevron-up' : 'chevron-down'}
              size={20}
              color={Colors.textMuted}
            />
          </TouchableOpacity>

          {expandedSection === 'about' && (
            <View style={styles.menuBody}>
              <View style={styles.aboutRow}>
                <Text style={styles.aboutLabel}>App Version</Text>
                <View style={styles.versionPill}>
                  <Text style={styles.versionPillText}>v{appVersion}</Text>
                </View>
              </View>

              <View style={styles.divider} />

              <TouchableOpacity
                style={styles.aboutRow}
                onPress={() => setLegalModal('privacy')}
              >
                <Text style={styles.aboutLabel}>Privacy Policy</Text>
                <Ionicons
                  name="chevron-forward"
                  size={18}
                  color={Colors.textMuted}
                />
              </TouchableOpacity>

              <View style={styles.divider} />

              <TouchableOpacity
                style={styles.aboutRow}
                onPress={() => setLegalModal('terms')}
              >
                <Text style={styles.aboutLabel}>Terms & Conditions</Text>
                <Ionicons
                  name="chevron-forward"
                  size={18}
                  color={Colors.textMuted}
                />
              </TouchableOpacity>
            </View>
          )}
        </View>
      </ScrollView>

      {/* Privacy Policy / Terms Modal */}
      <Modal
        visible={legalModal !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setLegalModal(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {legalModal === 'privacy'
                  ? 'Privacy Policy'
                  : 'Terms & Conditions'}
              </Text>
              <TouchableOpacity onPress={() => setLegalModal(null)}>
                <Ionicons name="close" size={22} color={Colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalScroll}>
              {legalModal === 'privacy' ? (
                <Text style={styles.modalBodyText}>
                  PackerSolutions Admin collects only the operational, partner,
                  and account details required to manage bookings, dispatches,
                  and settlements.{'\n\n'}
                  All personal and business information (including contact
                  numbers, GSTIN, and login activity) is stored securely and
                  never sold to third parties.{'\n\n'}
                  For data access or deletion requests, contact
                  support@packersolutions.in.
                </Text>
              ) : (
                <Text style={styles.modalBodyText}>
                  By using PackerSolutions Admin (v{appVersion}), you agree to
                  use this application solely for authorized dispatch, partner
                  management, and financial reconciliation workflows.{'\n\n'}
                  Account credentials must be kept confidential, and any
                  unauthorized access should be reported immediately to your
                  administrator.
                </Text>
              )}
            </ScrollView>

            <TouchableOpacity
              style={styles.primaryBtn}
              onPress={() => setLegalModal(null)}
            >
              <Text style={styles.primaryBtnText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  heroHeader: {
    backgroundColor: Colors.navyDeep,
    paddingBottom: 18,
    paddingHorizontal: 18,
    borderBottomLeftRadius: 26,
    borderBottomRightRadius: 26,
  },
  topHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  greetingSub: {
    fontSize: 10,
    fontWeight: '800',
    color: Colors.amberGold,
    letterSpacing: 0.6,
  },
  headerTitle: {
    fontSize: 21,
    fontWeight: '900',
    color: Colors.white,
    marginTop: 2,
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(244, 63, 94, 0.22)',
    borderWidth: 1,
    borderColor: 'rgba(244, 63, 94, 0.45)',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
  },
  logoutText: {
    color: Colors.white,
    fontSize: 12,
    fontWeight: '800',
  },
  activeAdminCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.navyElevated,
    borderRadius: 16,
    padding: 14,
    marginTop: 14,
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.2)',
  },
  activeAdminLabel: {
    fontSize: 9,
    fontWeight: '800',
    color: Colors.amberGold,
    letterSpacing: 0.6,
  },
  activeAdminName: {
    fontSize: 15,
    fontWeight: '900',
    color: Colors.white,
    marginTop: 2,
  },
  activeAdminSub: {
    fontSize: 11,
    color: '#94A3B8',
    marginTop: 2,
  },
  activeRoleBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: Colors.amberGold,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
  },
  activeRoleText: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.navyDeep,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 38,
  },
  feedbackBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.brandBlueLight,
    borderWidth: 1,
    borderColor: Colors.brandBlueSoft,
    padding: 12,
    borderRadius: 14,
    marginBottom: 14,
  },
  feedbackText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.brandBlueDark,
    flex: 1,
  },
  menuCard: {
    backgroundColor: Colors.surface,
    borderRadius: 18,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    overflow: 'hidden',
    ...Shadows.card,
  },
  menuHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 15,
    gap: 12,
  },
  menuIconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuHeaderText: {
    flex: 1,
  },
  menuTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  menuSubtitle: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  menuBody: {
    paddingHorizontal: 15,
    paddingBottom: 16,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: Colors.borderSubtle,
  },
  label: {
    fontSize: 10,
    fontWeight: '800',
    color: Colors.textSecondary,
    letterSpacing: 0.5,
    marginBottom: 5,
    marginTop: 6,
  },
  input: {
    backgroundColor: Colors.surfaceMuted,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginBottom: 8,
  },
  multilineInput: {
    minHeight: 72,
    textAlignVertical: 'top',
  },
  primaryBtn: {
    backgroundColor: Colors.navyDeep,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 6,
  },
  primaryBtnText: {
    color: Colors.white,
    fontSize: 13,
    fontWeight: '800',
  },
  logoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: Colors.surfaceMuted,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 10,
    marginBottom: 8,
  },
  logoFileName: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  logoHint: {
    fontSize: 11,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  secondaryChipBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.brandBlueLight,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 9,
  },
  secondaryChipBtnText: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.brandBlue,
  },
  subActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
  },
  subActionLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  subActionTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  subActionDesc: {
    fontSize: 11,
    color: Colors.textSecondary,
    marginTop: 1,
  },
  nestedBox: {
    backgroundColor: Colors.background,
    borderRadius: 12,
    padding: 12,
    marginTop: 6,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  sessionRow: {
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderSubtle,
  },
  sessionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sessionDevice: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  sessionMeta: {
    fontSize: 11,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  currentSessionPill: {
    backgroundColor: Colors.emeraldLight,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  currentSessionPillText: {
    fontSize: 10,
    fontWeight: '800',
    color: Colors.emeraldDark,
  },
  dangerOutlineBtn: {
    marginTop: 10,
    borderWidth: 1,
    borderColor: Colors.rose,
    borderRadius: 10,
    paddingVertical: 9,
    alignItems: 'center',
    backgroundColor: Colors.roseLight,
  },
  dangerOutlineBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.roseDark,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
  },
  toggleTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  toggleDesc: {
    fontSize: 11,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  divider: {
    height: 1,
    backgroundColor: Colors.borderSubtle,
    marginVertical: 2,
  },
  aboutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
  },
  aboutLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  versionPill: {
    backgroundColor: Colors.surfaceMuted,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  versionPillText: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.textSecondary,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: Colors.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    maxHeight: '75%',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '900',
    color: Colors.textPrimary,
  },
  modalScroll: {
    marginBottom: 16,
  },
  modalBodyText: {
    fontSize: 13,
    lineHeight: 20,
    color: Colors.textSecondary,
  },
});
