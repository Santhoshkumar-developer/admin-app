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
  Alert,
  KeyboardAvoidingView,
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
import { AdminRole, AdminUser } from '../../src/types/models';

const ACCOUNT_SETTINGS_STORAGE_KEY = '@packersolutions_account_settings_v1';

const ADMIN_ROLES: AdminRole[] = [
  'Super Admin',
  'Admin',
  'Dispatch Manager',
  'Finance Admin',
  'Supervisor',
];

function getRoleSummary(role: AdminRole): string {
  switch (role) {
    case 'Super Admin':
      return 'Full rights · Restore, Permanent Delete & Admin Users';
    case 'Admin':
      return 'Full operations · Soft Delete only';
    case 'Dispatch Manager':
      return 'Orders, Partners & Masters (Soft Delete)';
    case 'Finance Admin':
      return 'Order Payouts & Deposit Management';
    case 'Supervisor':
      return 'Field supervision · Assignable to Vendor Orders';
  }
}

function getRoleBadgeColors(role: AdminRole): { bg: string; text: string } {
  switch (role) {
    case 'Super Admin':
      return { bg: Colors.amberLight, text: Colors.amberDark };
    case 'Admin':
      return { bg: Colors.brandBlueLight, text: Colors.brandBlueDark };
    case 'Dispatch Manager':
      return { bg: Colors.emeraldLight, text: Colors.emeraldDark };
    case 'Finance Admin':
      return { bg: Colors.purpleLight, text: Colors.purpleAdmin };
    case 'Supervisor':
      return { bg: Colors.indigoLight, text: Colors.indigoAccent };
  }
}

type MenuSectionKey =
  | 'admins'
  | 'personal'
  | 'business'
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
  const admins = useAdminStore(state => state.admins);
  const canManageAdmins = useAdminStore(state => state.canManageAdmins);
  const createAdminUser = useAdminStore(state => state.createAdminUser);
  const updateAdminUser = useAdminStore(state => state.updateAdminUser);
  const toggleAdminActiveStatus = useAdminStore(
    state => state.toggleAdminActiveStatus
  );
  const deleteAdminUser = useAdminStore(state => state.deleteAdminUser);
  const accountSettings = useAdminStore(state => state.accountSettings);
  const saveAccountSettings = useAdminStore(state => state.saveAccountSettings);
  const logout = useAdminStore(state => state.logout);

  const isSuperAdmin = canManageAdmins();

  const [expandedSection, setExpandedSection] =
    useState<MenuSectionKey | null>('personal');
  const [feedbackBanner, setFeedbackBanner] = useState<string | null>(null);

  // Admin Users Management Modal State (Super Admin Only)
  const [adminModalVisible, setAdminModalVisible] = useState(false);
  const [editingAdmin, setEditingAdmin] = useState<AdminUser | null>(null);
  const [admName, setAdmName] = useState('');
  const [admMobile, setAdmMobile] = useState('');
  const [admEmail, setAdmEmail] = useState('');
  const [admRole, setAdmRole] = useState<AdminRole>('Admin');
  const [admActive, setAdmActive] = useState(true);
  const [isSavingAdmin, setIsSavingAdmin] = useState(false);

  // 1. Personal Details
  const [fullName, setFullName] = useState(currentAdmin.name);
  const [email, setEmail] = useState(currentAdmin.email);

  // 2. Business Details
  const [business, setBusiness] = useState<BusinessDetailsState>(
    DEFAULT_BUSINESS_DETAILS
  );

  // 3. Notifications
  const [notifications, setNotifications] = useState<NotificationPrefsState>(
    DEFAULT_NOTIFICATION_PREFS
  );

  // 4. About App Modals
  const [legalModal, setLegalModal] = useState<'privacy' | 'terms' | null>(null);

  const appVersion = Constants.expoConfig?.version || '2.43.0';

  useEffect(() => {
    setFullName(currentAdmin.name);
    setEmail(currentAdmin.email);
  }, [currentAdmin.admin_id, currentAdmin.name, currentAdmin.email]);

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
    if (!fullName.trim() || !email.trim()) {
      showFeedback('Please enter a valid Full Name and Email.');
      return;
    }
    setSavingSection('personal');
    try {
      await updateAdminUser(currentAdmin.admin_id, {
        name: fullName.trim(),
        email: email.trim(),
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

  const handleToggleNotification = async (
    key: keyof NotificationPrefsState,
    value: boolean
  ) => {
    const updated = { ...notifications, [key]: value };
    setNotifications(updated);
    await persistAccountSettings(business, updated);
  };

  const openAddAdminModal = () => {
    setEditingAdmin(null);
    setAdmName('');
    setAdmMobile('');
    setAdmEmail('');
    setAdmRole('Admin');
    setAdmActive(true);
    setAdminModalVisible(true);
  };

  const openEditAdminModal = (admin: AdminUser) => {
    setEditingAdmin(admin);
    setAdmName(admin.name);
    setAdmMobile(admin.mobile);
    setAdmEmail(admin.email);
    setAdmRole(admin.role);
    setAdmActive(admin.active);
    setAdminModalVisible(true);
  };

  const handleSaveAdminUser = async () => {
    if (isSavingAdmin) return;
    if (!admName.trim()) {
      Alert.alert('Required', 'Please enter the admin user name.');
      return;
    }
    const cleanMobile = admMobile.replace(/\D/g, '');
    if (cleanMobile.length !== 10) {
      Alert.alert('Required', 'Please enter a valid 10-digit mobile number.');
      return;
    }
    if (!admEmail.trim()) {
      Alert.alert('Required', 'Please enter an email address.');
      return;
    }

    setIsSavingAdmin(true);
    try {
      if (editingAdmin) {
        await updateAdminUser(editingAdmin.admin_id, {
          name: admName.trim(),
          mobile: cleanMobile,
          email: admEmail.trim().toLowerCase(),
          role: admRole,
          active: admActive,
        });
        showFeedback(`Updated ${admName.trim()} (${admRole}).`);
      } else {
        const created = await createAdminUser({
          name: admName.trim(),
          mobile: cleanMobile,
          email: admEmail.trim().toLowerCase(),
          role: admRole,
          active: admActive,
        });
        showFeedback(`Created ${created.name} (${created.role}).`);
      }
      setAdminModalVisible(false);
    } catch (err: any) {
      Alert.alert('Unable to Save', err?.message || 'Could not save admin user.');
    } finally {
      setIsSavingAdmin(false);
    }
  };

  const handleToggleAdminActive = async (admin: AdminUser) => {
    try {
      await toggleAdminActiveStatus(admin.admin_id);
      showFeedback(
        `${admin.name} ${admin.active ? 'deactivated' : 'activated'}.`
      );
    } catch (err: any) {
      Alert.alert('Action Blocked', err?.message || 'Unable to update status.');
    }
  };

  const confirmDeleteAdmin = (admin: AdminUser) => {
    Alert.alert(
      'Remove Admin Account',
      `Permanently remove ${admin.name} (${admin.role}) from Admin Users?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteAdminUser(admin.admin_id);
              showFeedback(`Removed ${admin.name} (${admin.admin_id}).`);
            } catch (err: any) {
              Alert.alert(
                'Action Blocked',
                err?.message || 'Unable to remove admin user.'
              );
            }
          },
        },
      ]
    );
  };

  return (
    <KeyboardAvoidingView style={styles.screen} behavior="padding">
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

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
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

        {/* 0. Admin Users & Roles Management (Super Admin Only) */}
        {isSuperAdmin && (
          <View style={styles.menuCard}>
            <TouchableOpacity
              style={styles.menuHeader}
              activeOpacity={0.75}
              onPress={() => toggleSection('admins')}
            >
              <View
                style={[
                  styles.menuIconBox,
                  { backgroundColor: Colors.amberLight },
                ]}
              >
                <MaterialCommunityIcons
                  name="shield-crown-outline"
                  size={20}
                  color={Colors.amberDark}
                />
              </View>
              <View style={styles.menuHeaderText}>
                <Text style={styles.menuTitle}>Admin Users & Roles</Text>
                <Text style={styles.menuSubtitle}>
                  {admins.length} team account{admins.length === 1 ? '' : 's'} ·
                  Super Admin, Admin & staff permissions
                </Text>
              </View>
              <Ionicons
                name={expandedSection === 'admins' ? 'chevron-up' : 'chevron-down'}
                size={20}
                color={Colors.textMuted}
              />
            </TouchableOpacity>

            {expandedSection === 'admins' && (
              <View style={styles.menuBody}>
                <View style={styles.adminTopBar}>
                  <Text style={styles.adminHintText}>
                    Super Admin has full rights (restore & hard delete). Admin
                    can operate normally and only soft delete.
                  </Text>
                  <TouchableOpacity
                    style={styles.addAdminBtn}
                    onPress={openAddAdminModal}
                    activeOpacity={0.85}
                  >
                    <Ionicons name="person-add" size={14} color={Colors.navyDeep} />
                    <Text style={styles.addAdminBtnText}>Add Admin</Text>
                  </TouchableOpacity>
                </View>

                {admins.map(adm => {
                  const isMe = adm.admin_id === currentAdmin.admin_id;
                  const roleStyle = getRoleBadgeColors(adm.role);
                  return (
                    <View key={adm.admin_id} style={styles.adminRowCard}>
                      <View style={styles.adminRowTop}>
                        <View style={{ flex: 1 }}>
                          <View style={styles.adminNameRow}>
                            <Text style={styles.adminRowName}>{adm.name}</Text>
                            {isMe && (
                              <View style={styles.currentSessionPill}>
                                <Text style={styles.currentSessionPillText}>
                                  You
                                </Text>
                              </View>
                            )}
                          </View>
                          <Text style={styles.adminRowSub}>
                            {adm.admin_id} • +91 {adm.mobile}
                          </Text>
                          <Text style={styles.adminRowSub}>{adm.email}</Text>
                        </View>
                        <View style={{ alignItems: 'flex-end', gap: 5 }}>
                          <View
                            style={[
                              styles.adminRoleChip,
                              { backgroundColor: roleStyle.bg },
                            ]}
                          >
                            <Text
                              style={[
                                styles.adminRoleChipText,
                                { color: roleStyle.text },
                              ]}
                            >
                              {adm.role}
                            </Text>
                          </View>
                          <View
                            style={[
                              styles.adminStatusChip,
                              {
                                backgroundColor: adm.active
                                  ? Colors.emeraldLight
                                  : Colors.roseLight,
                              },
                            ]}
                          >
                            <Text
                              style={[
                                styles.adminStatusChipText,
                                {
                                  color: adm.active
                                    ? Colors.emeraldDark
                                    : Colors.roseDark,
                                },
                              ]}
                            >
                              {adm.active ? 'Active' : 'Inactive'}
                            </Text>
                          </View>
                        </View>
                      </View>

                      <Text style={styles.adminPermHint}>
                        {getRoleSummary(adm.role)}
                      </Text>

                      <View style={styles.adminRowActions}>
                        <TouchableOpacity
                          style={styles.adminActionLink}
                          onPress={() => openEditAdminModal(adm)}
                        >
                          <Ionicons
                            name="create-outline"
                            size={14}
                            color={Colors.brandBlue}
                          />
                          <Text style={styles.adminActionText}>Edit</Text>
                        </TouchableOpacity>

                        {!isMe && (
                          <>
                            <TouchableOpacity
                              style={styles.adminActionLink}
                              onPress={() => handleToggleAdminActive(adm)}
                            >
                              <Ionicons
                                name={
                                  adm.active
                                    ? 'pause-circle-outline'
                                    : 'play-circle-outline'
                                }
                                size={14}
                                color={Colors.amberDark}
                              />
                              <Text
                                style={[
                                  styles.adminActionText,
                                  { color: Colors.amberDark },
                                ]}
                              >
                                {adm.active ? 'Deactivate' : 'Activate'}
                              </Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                              style={styles.adminActionLink}
                              onPress={() => confirmDeleteAdmin(adm)}
                            >
                              <Ionicons
                                name="trash-outline"
                                size={14}
                                color={Colors.roseDark}
                              />
                              <Text
                                style={[
                                  styles.adminActionText,
                                  { color: Colors.roseDark },
                                ]}
                              >
                                Remove
                              </Text>
                            </TouchableOpacity>
                          </>
                        )}
                      </View>
                    </View>
                  );
                })}
              </View>
            )}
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
                Full name, email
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

        {/* 3. Notifications */}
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
                    Partner onboarding and KYC verification updates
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

      {/* Add / Edit Admin User Modal (Super Admin Only) */}
      <Modal
        visible={adminModalVisible}
        transparent
        animationType="slide"
        statusBarTranslucent
        onRequestClose={() => setAdminModalVisible(false)}
      >
        <KeyboardAvoidingView behavior="padding" style={styles.modalOverlay}>
          <View
            style={[
              styles.modalCard,
              { maxHeight: '88%', paddingBottom: Math.max(insets.bottom, 18) + 10 },
            ]}
          >
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {editingAdmin ? 'Edit Admin User' : 'Add Admin User'}
              </Text>
              <TouchableOpacity onPress={() => setAdminModalVisible(false)}>
                <Ionicons name="close" size={22} color={Colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              <Text style={styles.label}>ROLE & PERMISSIONS</Text>
              <View style={styles.roleOptionGrid}>
                {ADMIN_ROLES.map(role => {
                  const selected = admRole === role;
                  return (
                    <TouchableOpacity
                      key={role}
                      style={[
                        styles.roleOptionChip,
                        selected && styles.roleOptionChipActive,
                      ]}
                      onPress={() => setAdmRole(role)}
                      activeOpacity={0.8}
                    >
                      <Text
                        style={[
                          styles.roleOptionText,
                          selected && styles.roleOptionTextActive,
                        ]}
                      >
                        {role}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
              <Text style={styles.roleSummaryNote}>
                {getRoleSummary(admRole)}
              </Text>

              <Text style={styles.label}>FULL NAME *</Text>
              <TextInput
                style={styles.input}
                value={admName}
                onChangeText={setAdmName}
                placeholder="e.g. Priya Nair"
                placeholderTextColor={Colors.textMuted}
              />

              <Text style={styles.label}>MOBILE NUMBER (10 DIGITS) *</Text>
              <TextInput
                style={styles.input}
                value={admMobile}
                onChangeText={t => setAdmMobile(t.replace(/\D/g, ''))}
                placeholder="9876543213"
                placeholderTextColor={Colors.textMuted}
                keyboardType="phone-pad"
                maxLength={10}
              />

              <Text style={styles.label}>EMAIL ADDRESS *</Text>
              <TextInput
                style={styles.input}
                value={admEmail}
                onChangeText={setAdmEmail}
                placeholder="admin@packersolutions.in"
                placeholderTextColor={Colors.textMuted}
                keyboardType="email-address"
                autoCapitalize="none"
              />

              <View style={styles.toggleRow}>
                <View style={{ flex: 1, paddingRight: 12 }}>
                  <Text style={styles.toggleTitle}>Account Active</Text>
                  <Text style={styles.toggleDesc}>
                    Allow this user to sign in with their mobile number
                  </Text>
                </View>
                <Switch
                  value={admActive}
                  onValueChange={setAdmActive}
                  disabled={editingAdmin?.admin_id === currentAdmin.admin_id}
                  trackColor={{ false: Colors.border, true: Colors.brandBlueSoft }}
                  thumbColor={admActive ? Colors.brandBlue : Colors.textMuted}
                />
              </View>

              <TouchableOpacity
                style={[styles.primaryBtn, isSavingAdmin && { opacity: 0.75 }]}
                onPress={handleSaveAdminUser}
                disabled={isSavingAdmin}
              >
                {isSavingAdmin ? (
                  <LoadingDots color="#FFFFFF" />
                ) : (
                  <Text style={styles.primaryBtnText}>
                    {editingAdmin ? 'Update Admin User' : 'Create Admin User'}
                  </Text>
                )}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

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
    </KeyboardAvoidingView>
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
  adminTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 12,
    backgroundColor: Colors.background,
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  adminHintText: {
    flex: 1,
    fontSize: 11,
    lineHeight: 16,
    color: Colors.textSecondary,
    fontWeight: '600',
  },
  addAdminBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: Colors.amberGold,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 10,
  },
  addAdminBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.navyDeep,
  },
  adminRowCard: {
    backgroundColor: Colors.background,
    borderRadius: 14,
    padding: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  adminRowTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },
  adminNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  adminRowName: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  adminRowSub: {
    fontSize: 11,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  adminRoleChip: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  adminRoleChipText: {
    fontSize: 10,
    fontWeight: '800',
  },
  adminStatusChip: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  adminStatusChipText: {
    fontSize: 10,
    fontWeight: '700',
  },
  adminPermHint: {
    fontSize: 11,
    color: Colors.textMuted,
    fontWeight: '600',
    marginTop: 8,
  },
  adminRowActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 14,
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: Colors.borderSubtle,
  },
  adminActionLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  adminActionText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.brandBlue,
  },
  roleOptionGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 6,
  },
  roleOptionChip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceMuted,
  },
  roleOptionChipActive: {
    backgroundColor: Colors.navyDeep,
    borderColor: Colors.navyDeep,
  },
  roleOptionText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  roleOptionTextActive: {
    color: Colors.white,
  },
  roleSummaryNote: {
    fontSize: 11,
    color: Colors.brandBlueDark,
    backgroundColor: Colors.brandBlueLight,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    marginBottom: 8,
    fontWeight: '600',
  },
});
