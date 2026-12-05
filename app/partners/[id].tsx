import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Alert,
  KeyboardAvoidingView,
  Linking,
  Platform,
  StatusBar as RNStatusBar,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as DocumentPicker from 'expo-document-picker';
import * as Clipboard from 'expo-clipboard';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { LoadingDots } from '../../src/components/LoadingDots';
import { CoverageSelector } from '../../src/components/CoverageSelector';
import { CityPickerModal } from '../../src/components/CityPickerModal';
import { useAdminStore } from '../../src/store/adminStore';
import { uploadPartnerAgreementToDrive } from '../../src/services/sheetsApi';
import { Colors, Shadows } from '../../src/theme/colors';
import {
  AgreementStatus,
  DocumentVerificationStatus,
  OnboardingStatus,
  PartnerBusinessType,
  PartnerDocument,
  VendorServiceCoverage,
} from '../../src/types/models';
import {
  buildAgreementRequestMessage,
  buildVendorCredentialsMessage,
  deriveAgreementStatus,
  extractDriveFolderId,
  formatFileSize,
  getDefaultServiceCoverage,
  readPickedAssetAsBase64,
  summarizeCoverage,
  validateAgreementPdf,
  validateServiceCoverage,
} from '../../src/utils/pdfUpload';

type DetailTab = 'access' | 'coverage' | 'agreement' | 'profile';

const BUSINESS_TYPES: PartnerBusinessType[] = [
  'Sole Proprietorship',
  'Partnership',
  'Private Limited',
  'LLP',
  'Individual',
];

const DEFAULT_VEHICLE_OPTIONS = [
  'Tata Ace / 1 Ton',
  'Pickup / 1.5 Ton',
  '14 Ft Truck',
  '17 Ft Truck',
  '19 Ft Truck',
  '24 Ft Container',
  '32 Ft Container',
];

const SERVICE_OPTIONS = [
  'Home Relocation',
  'Office Shifting',
  'Intercity Moving',
  'Vehicle Transport',
  'Packing & Unpacking',
  'Storage & Warehousing',
];

const SUSPEND_REASONS = [
  'Pending Signed Agreement',
  'Documents Expired',
  'Payment / Compliance Hold',
  'Policy / SLA Violation',
];

export default function PartnerDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const topInset = Math.max(
    insets.top,
    Platform.OS === 'android' ? RNStatusBar.currentHeight || 32 : 44
  );

  const vendors = useAdminStore(state => state.vendors);
  const orders = useAdminStore(state => state.orders);
  const vehicles = useAdminStore(state => state.vehicles);
  const canManagePartners = useAdminStore(state => state.canManagePartners);
  const updatePartnerProfile = useAdminStore(
    state => state.updatePartnerProfile
  );
  const reviewPartnerDocument = useAdminStore(
    state => state.reviewPartnerDocument
  );
  const approvePartner = useAdminStore(state => state.approvePartner);
  const rejectPartner = useAdminStore(state => state.rejectPartner);
  const setPartnerLoginAccess = useAdminStore(
    state => state.setPartnerLoginAccess
  );
  const revokePartnerSession = useAdminStore(
    state => state.revokePartnerSession
  );
  const regeneratePartnerOtp = useAdminStore(
    state => state.regeneratePartnerOtp
  );
  const customApiUrl = useAdminStore(state => state.customApiUrl);

  const canEdit = canManagePartners();
  const vendorId = Array.isArray(id) ? id[0] : id || '';
  const vendor = vendors.find(v => v.vendor_id === vendorId) || vendors[0];

  const [activeTab, setActiveTab] = useState<DetailTab>('access');
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Editable Profile & Fleet fields
  const [tradeName, setTradeName] = useState(vendor?.trade_name || '');
  const [ownerName, setOwnerName] = useState(
    vendor?.owner_name || vendor?.name || ''
  );
  const [legalName, setLegalName] = useState(vendor?.legal_name || '');
  const [mobile, setMobile] = useState(vendor?.mobile || '');
  const [alternateMobile, setAlternateMobile] = useState(
    vendor?.alternate_mobile || ''
  );
  const [email, setEmail] = useState(vendor?.email || '');
  const [gstNumber, setGstNumber] = useState(vendor?.gst_number || '');
  const [businessType, setBusinessType] = useState<PartnerBusinessType>(
    vendor?.business_type || 'Sole Proprietorship'
  );
  const [registeredAddress, setRegisteredAddress] = useState(
    vendor?.registered_address || ''
  );
  const [baseCity, setBaseCity] = useState(vendor?.base_city || '');
  const [stateName, setStateName] = useState(vendor?.state || '');
  const [cityPickerVisible, setCityPickerVisible] = useState(false);
  const [pincode, setPincode] = useState(vendor?.pincode || '');
  const [tier, setTier] = useState(vendor?.tier || 'Bronze Vendor');
  const [depositReq, setDepositReq] = useState(
    String(vendor?.security_deposit_required ?? 30000)
  );
  const [depositPaid, setDepositPaid] = useState(
    String(vendor?.security_deposit_paid ?? 0)
  );
  const [selectedVehicles, setSelectedVehicles] = useState<string[]>(
    vendor?.vehicle_types && vendor.vehicle_types.length > 0
      ? vendor.vehicle_types
      : ['Tata Ace / 1 Ton']
  );
  const [crewCapacity, setCrewCapacity] = useState<number>(
    vendor?.crew_capacity || 4
  );
  const [selectedServices, setSelectedServices] = useState<string[]>(
    vendor?.service_types && vendor.service_types.length > 0
      ? vendor.service_types
      : ['Home Relocation']
  );

  // Editable Service Coverage state
  const [coverageDraft, setCoverageDraft] = useState<VendorServiceCoverage>(
    vendor?.service_coverage ||
      getDefaultServiceCoverage(vendor?.operating_locations)
  );
  const [savingCoverage, setSavingCoverage] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileErrors, setProfileErrors] = useState<Record<string, string>>(
    {}
  );
  const [profileSubmitError, setProfileSubmitError] = useState<string | null>(
    null
  );

  const clearProfileError = (field: string) => {
    setProfileErrors(prev => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
    if (profileSubmitError) setProfileSubmitError(null);
  };

  // Approval / Rejection / Suspend states
  const [showRejectInput, setShowRejectInput] = useState(false);
  const [rejectReason, setRejectReason] = useState(vendor?.admin_notes || '');
  const [showSuspendBox, setShowSuspendBox] = useState(false);
  const [suspendReason, setSuspendReason] = useState(
    vendor?.login_disabled_reason || SUSPEND_REASONS[0]
  );
  const [editingLoginMobile, setEditingLoginMobile] = useState(false);
  const [loginMobileDraft, setLoginMobileDraft] = useState(
    vendor?.mobile || ''
  );
  const [actionLoading, setActionLoading] = useState<
    'approve' | 'reject' | 'login' | 'revoke' | null
  >(null);

  // PDF Agreement state
  const [agreementRef, setAgreementRef] = useState(vendor?.agreement_ref || '');
  const [pickedPdf, setPickedPdf] =
    useState<DocumentPicker.DocumentPickerAsset | null>(null);
  const [driveFolderInput, setDriveFolderInput] = useState('');
  const [showDriveFolderConfig, setShowDriveFolderConfig] = useState(false);
  const [isUploadingAgreement, setIsUploadingAgreement] = useState(false);
  const [docRemarkDraft, setDocRemarkDraft] = useState(
    'Please re-upload a clear signed PDF copy.'
  );
  const [docCorrectionTargetId, setDocCorrectionTargetId] = useState<
    string | null
  >(null);

  useEffect(() => {
    if (!vendor) return;
    setTradeName(vendor.trade_name || vendor.name);
    setOwnerName(vendor.owner_name || vendor.name);
    setLegalName(vendor.legal_name || '');
    setMobile(vendor.mobile || '');
    setLoginMobileDraft(vendor.mobile || '');
    setAlternateMobile(vendor.alternate_mobile || '');
    setEmail(vendor.email || '');
    setGstNumber(vendor.gst_number || '');
    setBusinessType(vendor.business_type || 'Sole Proprietorship');
    setRegisteredAddress(vendor.registered_address || '');
    setBaseCity(vendor.base_city || '');
    setStateName(vendor.state || '');
    setPincode(vendor.pincode || '');
    setTier(vendor.tier || 'Bronze Vendor');
    setDepositReq(String(vendor.security_deposit_required ?? 30000));
    setDepositPaid(String(vendor.security_deposit_paid ?? 0));
    setSelectedVehicles(
      vendor.vehicle_types && vendor.vehicle_types.length > 0
        ? vendor.vehicle_types
        : ['Tata Ace / 1 Ton']
    );
    setCrewCapacity(vendor.crew_capacity || 4);
    setSelectedServices(
      vendor.service_types && vendor.service_types.length > 0
        ? vendor.service_types
        : ['Home Relocation']
    );
    setCoverageDraft(
      vendor.service_coverage ||
        getDefaultServiceCoverage(vendor.operating_locations)
    );
    setAgreementRef(vendor.agreement_ref || '');
  }, [vendor?.vendor_id]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3500);
  };

  if (!vendor) {
    return (
      <View style={[styles.screen, { justifyContent: 'center', alignItems: 'center', padding: 24 }]}>
        <StatusBar style="light" />
        <Ionicons name="person-outline" size={48} color={Colors.white} />
        <Text style={{ color: Colors.white, fontSize: 16, fontWeight: '800', marginTop: 12 }}>
          Partner Not Found
        </Text>
        <TouchableOpacity
          style={[styles.primaryPillBtn, { marginTop: 16, paddingHorizontal: 24, flex: 0 }]}
          onPress={() => router.replace('/(tabs)/partners')}
        >
          <Text style={styles.primaryPillText}>Back to Partners</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const partnerOrders = orders.filter(o => o.vendor_id === vendor.vendor_id);
  const status: OnboardingStatus =
    vendor.onboarding_status ||
    (vendor.active ? 'Approved' : 'Pending Verification');
  const agreementStatus: AgreementStatus = deriveAgreementStatus(vendor);
  const coverageSummary = summarizeCoverage(
    vendor.service_coverage,
    vendor.operating_locations
  );

  // Readiness Score out of 4
  const hasBasics = Boolean(vendor.trade_name || vendor.name) && Boolean(vendor.mobile);
  const hasCoverage = Boolean(
    vendor.service_coverage
      ? (vendor.service_coverage.intra_city_enabled &&
          vendor.service_coverage.intra_city_cities.length > 0) ||
        (vendor.service_coverage.inter_city_enabled &&
          vendor.service_coverage.inter_city_pickup_cities.length > 0)
      : (vendor.operating_locations || []).length > 0
  );
  const hasAgreement =
    agreementStatus === 'Verified' || agreementStatus === 'Pending Review';
  const isLoginReady = Boolean(vendor.active);
  const readinessScore =
    (hasBasics ? 1 : 0) +
    (hasCoverage ? 1 : 0) +
    (hasAgreement ? 1 : 0) +
    (isLoginReady ? 1 : 0);

  const hasActiveSession = Boolean(
    vendor.refresh_token &&
      vendor.token_expires_at &&
      new Date(vendor.token_expires_at).getTime() > Date.now()
  );

  const availableVehicleNames =
    vehicles.filter(v => v.active && !v.is_deleted).length > 0
      ? vehicles.filter(v => v.active && !v.is_deleted).map(v => v.name)
      : DEFAULT_VEHICLE_OPTIONS;

  const getAgreementBadgeStyle = (st: AgreementStatus) => {
    switch (st) {
      case 'Verified':
        return { bg: Colors.emeraldLight, text: Colors.emeraldDark };
      case 'Pending Review':
        return { bg: Colors.amberLight, text: Colors.amberDark };
      case 'Correction Needed':
        return { bg: Colors.roseLight, text: Colors.roseDark };
      default:
        return { bg: Colors.surfaceMuted, text: Colors.textSecondary };
    }
  };

  const getStatusBadgeStyle = () => {
    switch (status) {
      case 'Approved':
        return { bg: Colors.emeraldLight, text: Colors.emeraldDark };
      case 'Pending Verification':
        return { bg: Colors.amberLight, text: Colors.amberDark };
      case 'Correction Requested':
        return { bg: Colors.brandOrangeLight, text: Colors.brandOrange };
      case 'Rejected':
        return { bg: Colors.roseLight, text: Colors.roseDark };
      default:
        return { bg: Colors.surfaceMuted, text: Colors.navyDeep };
    }
  };

  const badgeStyle = getStatusBadgeStyle();
  const agreementBadge = getAgreementBadgeStyle(agreementStatus);

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)/partners');
    }
  };

  const confirmIfAgreementMissing = (
    actionLabel: string,
    onProceed: () => void
  ) => {
    if (agreementStatus !== 'Verified') {
      Alert.alert(
        'PDF Agreement Not Verified',
        `Current agreement status is "${agreementStatus}". Are you sure you want to ${actionLabel} before collecting/verifying the signed PDF agreement?`,
        [
          {
            text: 'Go to Agreement',
            onPress: () => setActiveTab('agreement'),
          },
          {
            text: 'Proceed Anyway',
            style: 'destructive',
            onPress: onProceed,
          },
        ]
      );
      return;
    }
    onProceed();
  };

  const executeApprovePartner = async () => {
    if (actionLoading) return;
    setActionLoading('approve');
    try {
      await approvePartner(vendor.vendor_id, {
        tier,
        depositReq: Number(depositReq) || 30000,
        depositPaid: Number(depositPaid) || 0,
        adminNotes:
          'Approved. Business details, coverage and onboarding reviewed.',
      });
      showToast(
        `Partner Approved & Activated! Login enabled on +91 ${vendor.mobile}.`
      );
    } catch (err: any) {
      showToast(err?.message || 'Failed to approve partner.');
    } finally {
      setActionLoading(null);
    }
  };

  const handleApprovePartner = () => {
    confirmIfAgreementMissing('approve & activate this vendor', () => {
      executeApprovePartner();
    });
  };

  const handleRejectPartner = async () => {
    if (actionLoading) return;
    if (!rejectReason.trim()) {
      showToast('Please enter a rejection reason.');
      return;
    }
    setActionLoading('reject');
    try {
      await rejectPartner(vendor.vendor_id, rejectReason.trim());
      setShowRejectInput(false);
      showToast('Partner application rejected. Login access blocked.');
    } finally {
      setActionLoading(null);
    }
  };

  const handleEnableLogin = () => {
    confirmIfAgreementMissing('enable Vendor App login access', async () => {
      setActionLoading('login');
      try {
        await setPartnerLoginAccess(vendor.vendor_id, true);
        setShowSuspendBox(false);
        showToast(`Vendor App login ENABLED for +91 ${vendor.mobile}.`);
      } finally {
        setActionLoading(null);
      }
    });
  };

  const handleConfirmSuspendLogin = async () => {
    setActionLoading('login');
    try {
      await setPartnerLoginAccess(
        vendor.vendor_id,
        false,
        suspendReason.trim() || 'Suspended by Admin'
      );
      setShowSuspendBox(false);
      showToast('Vendor App login SUSPENDED & active session revoked.');
    } finally {
      setActionLoading(null);
    }
  };

  const handleRevokeSession = async () => {
    setActionLoading('revoke');
    try {
      await revokePartnerSession(vendor.vendor_id);
      showToast('Active Vendor App session revoked. Vendor must re-verify OTP.');
    } finally {
      setActionLoading(null);
    }
  };

  const handleRotateOtp = async () => {
    const code = await regeneratePartnerOtp(vendor.vendor_id);
    showToast(`New 4-digit Vendor Login OTP generated: ${code}`);
  };

  const handleSaveLoginMobile = async () => {
    const clean = loginMobileDraft.replace(/\D/g, '');
    if (clean.length !== 10) {
      Alert.alert('Invalid Mobile', 'Enter a valid 10-digit mobile number.');
      return;
    }
    try {
      await updatePartnerProfile(vendor.vendor_id, { mobile: clean });
      setMobile(clean);
      setEditingLoginMobile(false);
      showToast(
        `Login mobile updated to +91 ${clean}. Active session revoked & new OTP issued.`
      );
    } catch (err: any) {
      Alert.alert('Update Failed', err?.message || 'Unable to update mobile.');
    }
  };

  const handleCopyCredentials = async () => {
    try {
      await Clipboard.setStringAsync(buildVendorCredentialsMessage(vendor));
      showToast('Vendor login credentials copied to clipboard!');
    } catch {
      showToast('Unable to copy to clipboard.');
    }
  };

  const handleCopyAgreementRequest = async () => {
    try {
      await Clipboard.setStringAsync(buildAgreementRequestMessage(vendor));
      showToast('Agreement request message copied! Paste in WhatsApp/SMS.');
    } catch {
      showToast('Unable to copy message.');
    }
  };

  const handleSaveCoverage = async () => {
    const check = validateServiceCoverage(coverageDraft);
    if (!check.valid) {
      Alert.alert('Incomplete Coverage', check.error || 'Check coverage fields.');
      return;
    }
    setSavingCoverage(true);
    try {
      await updatePartnerProfile(vendor.vendor_id, {
        service_coverage: coverageDraft,
      });
      showToast('City coverage saved and synced!');
    } finally {
      setSavingCoverage(false);
    }
  };

  const handleSaveProfile = async () => {
    if (savingProfile) return;
    setProfileSubmitError(null);

    const nextErrors: Record<string, string> = {};
    if (!tradeName.trim()) {
      nextErrors.tradeName = 'Please enter Company / Trade Name.';
    }
    if (!ownerName.trim()) {
      nextErrors.ownerName = 'Please enter Owner / Contact Name.';
    }

    const trimmedEmail = email.trim();
    if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      nextErrors.email = 'Please enter a valid email address.';
    }

    const cleanAlt = alternateMobile.replace(/\D/g, '');
    if (cleanAlt.length > 0 && cleanAlt.length !== 10) {
      nextErrors.alternateMobile = 'Alternate phone must be 10 digits.';
    }

    const cleanGst = gstNumber.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
    if (cleanGst.length > 0 && cleanGst.length !== 15) {
      nextErrors.gstNumber = 'GSTIN must be 15 alphanumeric characters.';
    }

    if (!registeredAddress.trim()) {
      nextErrors.registeredAddress = 'Please enter Registered Business Address.';
    }
    if (!baseCity.trim()) {
      nextErrors.baseCity = 'Please select a Base City.';
    }

    const cleanPincode = pincode.replace(/\D/g, '');
    if (cleanPincode.length > 0 && cleanPincode.length !== 6) {
      nextErrors.pincode = 'Pincode must be 6 digits.';
    }

    const depReqNum = Number(depositReq);
    if (depositReq.trim().length > 0 && (isNaN(depReqNum) || depReqNum < 0)) {
      nextErrors.depositReq = 'Enter a valid deposit target.';
    }

    const depPaidNum = Number(depositPaid);
    if (depositPaid.trim().length > 0 && (isNaN(depPaidNum) || depPaidNum < 0)) {
      nextErrors.depositPaid = 'Enter a valid deposit paid amount.';
    }

    if (selectedVehicles.length === 0) {
      nextErrors.selectedVehicles = 'Select at least one vehicle.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setProfileErrors(nextErrors);
      return;
    }

    setProfileErrors({});
    setSavingProfile(true);
    try {
      await updatePartnerProfile(vendor.vendor_id, {
        name: ownerName.trim() || vendor.name,
        owner_name: ownerName.trim(),
        legal_name: legalName.trim() || tradeName.trim(),
        trade_name: tradeName.trim(),
        mobile: mobile.replace(/\D/g, ''),
        alternate_mobile: cleanAlt || undefined,
        email: trimmedEmail || undefined,
        gst_number: cleanGst || undefined,
        business_type: businessType,
        registered_address: registeredAddress.trim(),
        base_city: baseCity.trim() || undefined,
        state: stateName.trim() || undefined,
        pincode: cleanPincode || undefined,
        tier,
        security_deposit_required: depReqNum || 30000,
        security_deposit_paid: depPaidNum || 0,
        vehicle_types: selectedVehicles,
        crew_capacity: Number(crewCapacity) || 4,
        service_types: selectedServices,
      });
      showToast('Vendor business & fleet profile saved!');
    } catch (err: any) {
      setProfileSubmitError(err?.message || 'Unable to save profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePickAgreementPdf =
    async (): Promise<DocumentPicker.DocumentPickerAsset | null> => {
      try {
        const res = await DocumentPicker.getDocumentAsync({
          type: 'application/pdf',
          copyToCacheDirectory: true,
          base64: true,
        });
        if (res.canceled || !res.assets || res.assets.length === 0) {
          return null;
        }
        const asset = res.assets[0];
        const validation = validateAgreementPdf(asset);
        if (!validation.valid) {
          Alert.alert('Invalid PDF File', validation.error || 'Select a PDF <= 10 MB.');
          return null;
        }
        setPickedPdf(asset);
        return asset;
      } catch (err: any) {
        Alert.alert(
          'File Picker Error',
          err?.message || 'Unable to select PDF file.'
        );
        return null;
      }
    };

  const performAgreementUpload = async (
    targetAsset: DocumentPicker.DocumentPickerAsset
  ) => {
    setIsUploadingAgreement(true);
    try {
      const docId = `DOC-AGR-${Date.now()}`;
      const docNumber =
        agreementRef.trim() ||
        `AGR-${Math.floor(100000 + Math.random() * 900000)}`;
      const fileName = targetAsset.name || 'partner_agreement.pdf';
      const mimeType = targetAsset.mimeType || 'application/pdf';
      const base64Data = await readPickedAssetAsBase64(targetAsset);
      const folderId = extractDriveFolderId(driveFolderInput);

      const driveRes = await uploadPartnerAgreementToDrive(
        {
          vendorId: vendor.vendor_id,
          vendorName: vendor.trade_name || vendor.name,
          vendor,
          docId,
          docNumber,
          fileName,
          mimeType,
          base64Data,
          fileSize: targetAsset.size,
          folderId: folderId || undefined,
        },
        customApiUrl
      );

      if (!driveRes.success) {
        Alert.alert(
          'Google Drive Upload Failed',
          driveRes.error || 'Could not upload PDF to Google Drive. Check Apps Script deployment.'
        );
        return;
      }

      const resolvedFileUrl = driveRes.fileUrl || driveRes.driveUrl;
      const uploadedAt = new Date().toISOString();
      const newDoc: PartnerDocument = {
        id: docId,
        category: 'business',
        title: 'Partner Agreement',
        docNumber,
        fileName,
        status: 'Pending',
        uploadedAt,
        fileUrl: resolvedFileUrl,
        driveFileId: driveRes.driveFileId,
        driveUrl: resolvedFileUrl,
        driveFolderUrl: driveRes.driveFolderUrl,
        mimeType,
        fileSize: targetAsset.size,
      };

      const existingDocs = (vendor.documents || []).filter(
        d => d.title !== 'Partner Agreement'
      );
      await updatePartnerProfile(vendor.vendor_id, {
        documents: [newDoc, ...existingDocs],
        agreement_url: resolvedFileUrl,
        agreement_ref: docNumber,
        agreement_file_name: fileName,
        agreement_status: 'Pending Review',
        agreement_uploaded_at: uploadedAt,
      });

      setPickedPdf(null);
      setAgreementRef(docNumber);
      showToast(
        `Agreement PDF uploaded to Google Drive (${
          driveRes.folderName || 'PackerSolutions Partner Agreements'
        })!`
      );
    } catch (err: any) {
      Alert.alert(
        'Upload Failed',
        err?.message || 'Could not upload Partner Agreement PDF.'
      );
    } finally {
      setIsUploadingAgreement(false);
    }
  };

  const handleUploadPartnerAgreement = async () => {
    if (isUploadingAgreement) return;
    let targetAsset = pickedPdf;
    if (!targetAsset) {
      targetAsset = await handlePickAgreementPdf();
      if (!targetAsset) return;
    }

    const alreadyHasAgreement = Boolean(
      vendor.agreement_url ||
        (vendor.documents || []).some(d =>
          d.title.toLowerCase().includes('agreement')
        )
    );
    if (alreadyHasAgreement) {
      Alert.alert(
        'Replace Existing Agreement PDF?',
        'This partner already has a Partner Agreement on file. Replace it with the newly selected PDF?',
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Replace PDF',
            onPress: () => performAgreementUpload(targetAsset!),
          },
        ]
      );
      return;
    }
    await performAgreementUpload(targetAsset);
  };

  const handleDocStatusChange = async (
    docId: string,
    nextStatus: DocumentVerificationStatus,
    remarks?: string
  ) => {
    await reviewPartnerDocument(vendor.vendor_id, docId, nextStatus, remarks);
    setDocCorrectionTargetId(null);
    showToast(`Document marked as ${nextStatus}.`);
  };

  return (
    <KeyboardAvoidingView style={styles.screen} behavior="padding">
      <StatusBar style="light" />

      {/* TOP NAVY HEADER (Reference UI Header + Live Status Pill) */}
      <View style={[styles.topHero, { paddingTop: topInset + 10 }]}>
        <View style={styles.topNavRow}>
          <TouchableOpacity
            style={styles.headerBackBtn}
            onPress={handleBack}
            activeOpacity={0.8}
          >
            <Ionicons name="arrow-back" size={20} color={Colors.white} />
          </TouchableOpacity>

          <Text style={styles.headerCenterTitle}>Partner Profile</Text>

          <TouchableOpacity
            disabled={!canEdit}
            onPress={() => {
              setActiveTab('access');
              if (vendor.active) {
                setShowSuspendBox(true);
              } else {
                handleEnableLogin();
              }
            }}
            style={[
              styles.headerStatusPill,
              {
                backgroundColor: vendor.active
                  ? Colors.emerald
                  : Colors.amberGold,
              },
            ]}
            activeOpacity={0.85}
          >
            <Text
              style={[
                styles.headerStatusPillText,
                { color: vendor.active ? Colors.white : Colors.navyDeep },
              ]}
            >
              {vendor.active ? 'Active' : 'Locked'}
            </Text>
            <View style={styles.headerStatusCircle}>
              <Ionicons
                name={vendor.active ? 'lock-open' : 'lock-closed'}
                size={11}
                color={vendor.active ? Colors.emeraldDark : Colors.roseDark}
              />
            </View>
          </TouchableOpacity>
        </View>

        <View style={styles.heroIdentityBlock}>
          <Text style={styles.heroCompanyName} numberOfLines={1}>
            {vendor.trade_name || vendor.name}
          </Text>
          <Text style={styles.heroMetaLine}>
            #{vendor.vendor_id} • +91 {vendor.mobile} • {vendor.tier}
          </Text>
        </View>
      </View>

      {/* ROUNDED WHITE SHEET WITH OVERLAPPING READINESS RING */}
      <View style={styles.sheetOuter}>
        <View style={styles.floatingRingWrap}>
          <View style={styles.floatingRingOuter}>
            <View
              style={[
                styles.floatingRingInner,
                {
                  borderColor:
                    readinessScore === 4 ? Colors.emerald : Colors.amberGold,
                },
              ]}
            >
              <Text style={styles.floatingRingValue}>{readinessScore}/4</Text>
              <Text style={styles.floatingRingLabel}>Ready</Text>
            </View>
          </View>
        </View>

        <View style={styles.sheetHandle} />

        {/* 4 Clean Section Pill Tabs */}
        <View style={styles.tabBar}>
          {[
            { id: 'access' as DetailTab, label: 'Access' },
            { id: 'coverage' as DetailTab, label: 'Coverage' },
            { id: 'agreement' as DetailTab, label: 'Agreement' },
            { id: 'profile' as DetailTab, label: 'Profile' },
          ].map(t => {
            const active = activeTab === t.id;
            return (
              <TouchableOpacity
                key={t.id}
                style={[styles.tabPill, active && styles.tabPillActive]}
                onPress={() => setActiveTab(t.id)}
              >
                <Text
                  style={[
                    styles.tabPillText,
                    active && styles.tabPillTextActive,
                  ]}
                >
                  {t.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {toastMsg && (
            <View style={styles.toastBanner}>
              <Ionicons
                name="checkmark-circle"
                size={18}
                color={Colors.emeraldDark}
              />
              <Text style={styles.toastText}>{toastMsg}</Text>
            </View>
          )}

          {!canEdit && (
            <View style={styles.readOnlyBanner}>
              <Ionicons
                name="eye-outline"
                size={16}
                color={Colors.amberDark}
              />
              <Text style={styles.readOnlyText}>
                Read-only view. Only Super Admin or Dispatch Manager can modify
                onboarding, coverage, agreements, or vendor login access.
              </Text>
            </View>
          )}

          {/* =============================================================== */}
          {/* TAB 1: ACCESS & APPROVAL                                        */}
          {/* =============================================================== */}
          {activeTab === 'access' && (
            <View style={styles.sectionStack}>
              {/* Reference-style Dual-Column Summary Card */}
              <View
                style={[
                  styles.cleanCard,
                  {
                    borderColor:
                      status === 'Approved'
                        ? Colors.emerald
                        : Colors.brandBlue,
                    borderWidth: 1.5,
                  },
                ]}
              >
                <View style={styles.cardTopSplit}>
                  <Text style={styles.accentIdTitle}>
                    Partner #{vendor.vendor_id}
                  </Text>
                  <View
                    style={[
                      styles.statusChip,
                      { backgroundColor: badgeStyle.bg },
                    ]}
                  >
                    <Text
                      style={[
                        styles.statusChipText,
                        { color: badgeStyle.text },
                      ]}
                    >
                      {status}
                    </Text>
                  </View>
                </View>

                <View style={styles.dualColGrid}>
                  <View style={styles.dualColItem}>
                    <View
                      style={[
                        styles.miniCircle,
                        { backgroundColor: Colors.brandBlueLight },
                      ]}
                    >
                      <MaterialCommunityIcons
                        name="map-marker-path"
                        size={16}
                        color={Colors.brandBlue}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.dualColLabel}>Coverage</Text>
                      <Text style={styles.dualColVal} numberOfLines={2}>
                        {coverageSummary.shortLine}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.dualColItem}>
                    <View
                      style={[
                        styles.miniCircle,
                        { backgroundColor: agreementBadge.bg },
                      ]}
                    >
                      <MaterialCommunityIcons
                        name="file-pdf-box"
                        size={16}
                        color={agreementBadge.text}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.dualColLabel}>PDF Agreement</Text>
                      <Text style={styles.dualColVal}>{agreementStatus}</Text>
                    </View>
                  </View>
                </View>

                <View style={styles.dashedDivider} />

                {status === 'Approved' ? (
                  <View style={styles.approvedBanner}>
                    <Ionicons
                      name="checkmark-circle"
                      size={20}
                      color={Colors.emeraldDark}
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.approvedTitle}>
                        Onboarding Approved
                      </Text>
                      <Text style={styles.approvedSub}>
                        Reviewed by {vendor.reviewed_by || 'Admin'}
                        {vendor.reviewed_at
                          ? ` on ${new Date(vendor.reviewed_at).toLocaleDateString()}`
                          : ''}
                      </Text>
                    </View>
                  </View>
                ) : (
                  canEdit && (
                    <View>
                      <View style={styles.pillDualRow}>
                        <TouchableOpacity
                          style={[
                            styles.secondaryPillBtn,
                            {
                              borderColor: Colors.rose,
                              backgroundColor: Colors.roseLight,
                            },
                          ]}
                          onPress={() => setShowRejectInput(prev => !prev)}
                          disabled={actionLoading !== null}
                        >
                          <Text
                            style={[
                              styles.secondaryPillText,
                              { color: Colors.roseDark },
                            ]}
                          >
                            Reject
                          </Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                          style={[
                            styles.primaryPillBtn,
                            { backgroundColor: Colors.emeraldDark },
                          ]}
                          onPress={handleApprovePartner}
                          disabled={actionLoading !== null}
                        >
                          {actionLoading === 'approve' ? (
                            <LoadingDots color={Colors.white} size={5} />
                          ) : (
                            <>
                              <Ionicons
                                name="checkmark-done"
                                size={16}
                                color={Colors.white}
                              />
                              <Text style={styles.primaryPillText}>
                                Approve & Activate
                              </Text>
                            </>
                          )}
                        </TouchableOpacity>
                      </View>

                      {showRejectInput && (
                        <View style={styles.inlineActionBox}>
                          <Text style={[styles.label, { color: Colors.roseDark }]}>
                            REASON FOR REJECTION
                          </Text>
                          <TextInput
                            style={[styles.input, { minHeight: 60 }]}
                            value={rejectReason}
                            onChangeText={setRejectReason}
                            placeholder="Enter official rejection reason..."
                            placeholderTextColor={Colors.textMuted}
                            multiline
                          />
                          <TouchableOpacity
                            style={[
                              styles.primaryPillBtn,
                              { backgroundColor: Colors.roseDark, flex: 0 },
                            ]}
                            onPress={handleRejectPartner}
                            disabled={actionLoading !== null}
                          >
                            <Text style={styles.primaryPillText}>
                              Confirm Rejection
                            </Text>
                          </TouchableOpacity>
                        </View>
                      )}
                    </View>
                  )
                )}
              </View>

              {/* VENDOR APP LOGIN ACCESS GOVERNANCE CARD */}
              <View style={styles.cleanCard}>
                <View style={styles.cardTopSplit}>
                  <Text style={styles.accentIdTitle}>
                    Vendor App Login Access
                  </Text>
                  <View
                    style={[
                      styles.statusChip,
                      {
                        backgroundColor: vendor.active
                          ? Colors.emeraldLight
                          : Colors.roseLight,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.statusChipText,
                        {
                          color: vendor.active
                            ? Colors.emeraldDark
                            : Colors.roseDark,
                        },
                      ]}
                    >
                      {vendor.active ? 'Login Enabled' : 'Login Locked'}
                    </Text>
                  </View>
                </View>

                {!vendor.active && vendor.login_disabled_reason ? (
                  <View style={styles.suspendReasonBanner}>
                    <Ionicons
                      name="lock-closed"
                      size={15}
                      color={Colors.roseDark}
                    />
                    <Text style={styles.suspendReasonText}>
                      Reason: {vendor.login_disabled_reason}
                    </Text>
                  </View>
                ) : null}

                {/* Login Mobile & OTP Grid */}
                <View style={styles.credentialsBox}>
                  <View style={styles.credCol}>
                    <Text style={styles.credLabel}>LOGIN MOBILE</Text>
                    <Text style={styles.credValue}>+91 {vendor.mobile}</Text>
                    {canEdit && (
                      <TouchableOpacity
                        onPress={() => {
                          setLoginMobileDraft(vendor.mobile);
                          setEditingLoginMobile(prev => !prev);
                        }}
                      >
                        <Text style={styles.inlineLink}>Change Mobile</Text>
                      </TouchableOpacity>
                    )}
                  </View>

                  <View style={styles.credDivider} />

                  <View style={styles.credCol}>
                    <Text style={styles.credLabel}>4-DIGIT LOGIN OTP</Text>
                    <Text style={styles.credOtpValue}>
                      {vendor.last_otp || '4829'}
                    </Text>
                    {canEdit && (
                      <TouchableOpacity onPress={handleRotateOtp}>
                        <Text style={styles.inlineLink}>Rotate OTP</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </View>

                {editingLoginMobile && canEdit && (
                  <View style={styles.inlineActionBox}>
                    <Text style={styles.label}>
                      NEW 10-DIGIT LOGIN MOBILE (REVOKES ACTIVE SESSION)
                    </Text>
                    <TextInput
                      style={styles.input}
                      value={loginMobileDraft}
                      onChangeText={t =>
                        setLoginMobileDraft(t.replace(/\D/g, ''))
                      }
                      keyboardType="phone-pad"
                      maxLength={10}
                      placeholder="10-digit mobile number"
                      placeholderTextColor={Colors.textMuted}
                    />
                    <View style={styles.pillDualRow}>
                      <TouchableOpacity
                        style={styles.secondaryPillBtn}
                        onPress={() => setEditingLoginMobile(false)}
                      >
                        <Text style={styles.secondaryPillText}>Cancel</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.primaryPillBtn}
                        onPress={handleSaveLoginMobile}
                      >
                        <Text style={styles.primaryPillText}>
                          Update Mobile
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                )}

                {/* Session Status Row */}
                <View style={styles.sessionMetaRow}>
                  <Ionicons
                    name={hasActiveSession ? 'phone-portrait' : 'shield-outline'}
                    size={16}
                    color={
                      hasActiveSession ? Colors.emeraldDark : Colors.textMuted
                    }
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.sessionMetaTitle}>
                      {hasActiveSession
                        ? 'Vendor App Session Active'
                        : 'No Active Vendor App Session'}
                    </Text>
                    <Text style={styles.sessionMetaSub}>
                      {vendor.last_login_at
                        ? `Last login: ${new Date(vendor.last_login_at).toLocaleString()}`
                        : 'Vendor has not logged in yet'}
                      {vendor.login_updated_by
                        ? ` • Updated by ${vendor.login_updated_by}`
                        : ''}
                    </Text>
                  </View>
                </View>

                {canEdit && (
                  <>
                    <View style={[styles.pillDualRow, { marginTop: 12 }]}>
                      <TouchableOpacity
                        style={styles.secondaryPillBtn}
                        onPress={handleCopyCredentials}
                      >
                        <View style={styles.btnInnerRow}>
                          <Ionicons
                            name="copy-outline"
                            size={15}
                            color={Colors.textPrimary}
                          />
                          <Text style={styles.secondaryPillText}>
                            Copy Login
                          </Text>
                        </View>
                      </TouchableOpacity>

                      {vendor.active ? (
                        <TouchableOpacity
                          style={[
                            styles.primaryPillBtn,
                            { backgroundColor: Colors.roseDark },
                          ]}
                          onPress={() => setShowSuspendBox(prev => !prev)}
                          disabled={actionLoading !== null}
                        >
                          <Ionicons
                            name="lock-closed"
                            size={15}
                            color={Colors.white}
                          />
                          <Text style={styles.primaryPillText}>
                            Suspend Login
                          </Text>
                        </TouchableOpacity>
                      ) : (
                        <TouchableOpacity
                          style={[
                            styles.primaryPillBtn,
                            { backgroundColor: Colors.emeraldDark },
                          ]}
                          onPress={handleEnableLogin}
                          disabled={actionLoading !== null}
                        >
                          {actionLoading === 'login' ? (
                            <LoadingDots color={Colors.white} size={5} />
                          ) : (
                            <>
                              <Ionicons
                                name="lock-open"
                                size={15}
                                color={Colors.white}
                              />
                              <Text style={styles.primaryPillText}>
                                Enable Login
                              </Text>
                            </>
                          )}
                        </TouchableOpacity>
                      )}
                    </View>

                    {vendor.active && (
                      <TouchableOpacity
                        style={styles.forceLogoutBtn}
                        onPress={handleRevokeSession}
                        disabled={actionLoading !== null}
                      >
                        <Ionicons
                          name="log-out-outline"
                          size={15}
                          color={Colors.brandBlue}
                        />
                        <Text style={styles.forceLogoutText}>
                          Force Logout / Revoke Active Session
                        </Text>
                      </TouchableOpacity>
                    )}

                    {showSuspendBox && vendor.active && (
                      <View style={styles.inlineActionBox}>
                        <Text style={[styles.label, { color: Colors.roseDark }]}>
                          SELECT OR ENTER SUSPENSION REASON
                        </Text>
                        <View style={styles.chipsRow}>
                          {SUSPEND_REASONS.map(r => (
                            <TouchableOpacity
                              key={r}
                              style={[
                                styles.pillChip,
                                suspendReason === r && styles.pillChipActive,
                              ]}
                              onPress={() => setSuspendReason(r)}
                            >
                              <Text
                                style={[
                                  styles.pillChipText,
                                  suspendReason === r &&
                                    styles.pillChipTextActive,
                                ]}
                              >
                                {r}
                              </Text>
                            </TouchableOpacity>
                          ))}
                        </View>
                        <TextInput
                          style={styles.input}
                          value={suspendReason}
                          onChangeText={setSuspendReason}
                          placeholder="Custom suspension reason..."
                          placeholderTextColor={Colors.textMuted}
                        />
                        <View style={styles.pillDualRow}>
                          <TouchableOpacity
                            style={styles.secondaryPillBtn}
                            onPress={() => setShowSuspendBox(false)}
                          >
                            <Text style={styles.secondaryPillText}>Cancel</Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={[
                              styles.primaryPillBtn,
                              { backgroundColor: Colors.roseDark },
                            ]}
                            onPress={handleConfirmSuspendLogin}
                            disabled={actionLoading !== null}
                          >
                            <Text style={styles.primaryPillText}>
                              Confirm Lock
                            </Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    )}
                  </>
                )}
              </View>

              {/* Related Orders Quick Card */}
              <View style={styles.cleanCard}>
                <View style={styles.cardTopSplit}>
                  <Text style={styles.accentIdTitle}>
                    Assigned Orders ({partnerOrders.length})
                  </Text>
                  <TouchableOpacity onPress={() => router.push('/orders/create')}>
                    <Text style={styles.inlineLink}>+ New Order</Text>
                  </TouchableOpacity>
                </View>
                {partnerOrders.length === 0 ? (
                  <Text style={styles.emptyMutedText}>
                    No orders assigned to this vendor yet.
                  </Text>
                ) : (
                  partnerOrders.slice(0, 3).map(o => (
                    <TouchableOpacity
                      key={o.booking_id}
                      style={styles.relatedRow}
                      onPress={() => router.push(`/orders/${o.booking_id}`)}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={styles.relatedTitle}>
                          {o.booking_id} • {o.package_name}
                        </Text>
                        <Text style={styles.relatedSub}>{o.trip_datetime}</Text>
                      </View>
                      <Text style={styles.relatedVal}>₹{o.vendor_payout}</Text>
                    </TouchableOpacity>
                  ))
                )}
              </View>
            </View>
          )}

          {/* =============================================================== */}
          {/* TAB 2: INTER-CITY & INTRA-CITY COVERAGE                         */}
          {/* =============================================================== */}
          {activeTab === 'coverage' && (
            <View style={styles.sectionStack}>
              <CoverageSelector
                value={coverageDraft}
                onChange={setCoverageDraft}
                disabled={!canEdit}
              />

              {canEdit && (
                <TouchableOpacity
                  style={[
                    styles.primaryPillBtn,
                    { flex: 0, marginTop: 4 },
                    savingCoverage && { opacity: 0.7 },
                  ]}
                  onPress={handleSaveCoverage}
                  disabled={savingCoverage}
                >
                  {savingCoverage ? (
                    <LoadingDots color={Colors.white} size={5} />
                  ) : (
                    <>
                      <Ionicons
                        name="checkmark-circle"
                        size={17}
                        color={Colors.white}
                      />
                      <Text style={styles.primaryPillText}>
                        Save Pickup & Delivery Coverage
                      </Text>
                    </>
                  )}
                </TouchableOpacity>
              )}
            </View>
          )}

          {/* =============================================================== */}
          {/* TAB 3: VENDOR PDF AGREEMENT                                     */}
          {/* =============================================================== */}
          {activeTab === 'agreement' && (
            <View style={styles.sectionStack}>
              <View style={styles.cleanCard}>
                <View style={styles.cardTopSplit}>
                  <Text style={styles.accentIdTitle}>
                    Vendor PDF Agreement
                  </Text>
                  <View
                    style={[
                      styles.statusChip,
                      { backgroundColor: agreementBadge.bg },
                    ]}
                  >
                    <Text
                      style={[
                        styles.statusChipText,
                        { color: agreementBadge.text },
                      ]}
                    >
                      {agreementStatus}
                    </Text>
                  </View>
                </View>

                {/* Request PDF from Vendor Helper */}
                <TouchableOpacity
                  style={styles.requestMsgPill}
                  onPress={handleCopyAgreementRequest}
                  activeOpacity={0.85}
                >
                  <Ionicons
                    name="chatbubble-ellipses-outline"
                    size={16}
                    color={Colors.brandBlue}
                  />
                  <Text style={styles.requestMsgText}>
                    Copy Agreement Request Message for Vendor (WhatsApp/SMS)
                  </Text>
                </TouchableOpacity>

                {canEdit && (
                  <>
                    <View style={styles.dashedDivider} />

                    <View style={styles.cardTopSplit}>
                      <Text style={styles.label}>
                        UPLOAD / REPLACE AGREEMENT PDF (≤ 10 MB)
                      </Text>
                      <TouchableOpacity
                        onPress={() => setShowDriveFolderConfig(prev => !prev)}
                      >
                        <Text style={styles.inlineLink}>
                          {showDriveFolderConfig
                            ? 'Hide Drive Folder'
                            : 'Drive Folder'}
                        </Text>
                      </TouchableOpacity>
                    </View>

                    {showDriveFolderConfig && (
                      <TextInput
                        style={styles.input}
                        value={driveFolderInput}
                        onChangeText={setDriveFolderInput}
                        placeholder="Optional Google Drive Folder ID or URL"
                        placeholderTextColor={Colors.textMuted}
                        autoCapitalize="none"
                      />
                    )}

                    <TouchableOpacity
                      onPress={handlePickAgreementPdf}
                      disabled={isUploadingAgreement}
                      activeOpacity={0.85}
                      style={[
                        styles.pdfDropZone,
                        pickedPdf && styles.pdfDropZoneSelected,
                      ]}
                    >
                      <View
                        style={[
                          styles.pdfIconCircle,
                          {
                            backgroundColor: pickedPdf
                              ? Colors.roseLight
                              : Colors.brandBlueLight,
                          },
                        ]}
                      >
                        <MaterialCommunityIcons
                          name={
                            pickedPdf ? 'file-pdf-box' : 'file-upload-outline'
                          }
                          size={24}
                          color={pickedPdf ? Colors.roseDark : Colors.brandBlue}
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.pdfTitle} numberOfLines={1}>
                          {pickedPdf
                            ? pickedPdf.name
                            : 'Tap to Choose Signed PDF Agreement'}
                        </Text>
                        <Text style={styles.pdfSub}>
                          {pickedPdf
                            ? `Ready${
                                pickedPdf.size
                                  ? ` • ${formatFileSize(pickedPdf.size)}`
                                  : ''
                              }`
                            : 'Uploads to Google Drive & links in Google Sheets'}
                        </Text>
                      </View>
                      {pickedPdf && (
                        <TouchableOpacity onPress={() => setPickedPdf(null)}>
                          <Ionicons
                            name="close-circle"
                            size={20}
                            color={Colors.textMuted}
                          />
                        </TouchableOpacity>
                      )}
                    </TouchableOpacity>

                    <TextInput
                      style={[styles.input, { marginTop: 10 }]}
                      value={agreementRef}
                      onChangeText={setAgreementRef}
                      placeholder="Agreement Ref No (e.g. AGR-2026-001)"
                      placeholderTextColor={Colors.textMuted}
                    />

                    <TouchableOpacity
                      style={[
                        styles.primaryPillBtn,
                        { flex: 0 },
                        isUploadingAgreement && { opacity: 0.7 },
                      ]}
                      onPress={handleUploadPartnerAgreement}
                      disabled={isUploadingAgreement}
                    >
                      {isUploadingAgreement ? (
                        <LoadingDots color={Colors.white} size={5} />
                      ) : (
                        <>
                          <Ionicons
                            name="cloud-upload-outline"
                            size={17}
                            color={Colors.white}
                          />
                          <Text style={styles.primaryPillText}>
                            {pickedPdf
                              ? 'Upload PDF to Google Drive'
                              : 'Browse & Upload Agreement PDF'}
                          </Text>
                        </>
                      )}
                    </TouchableOpacity>
                  </>
                )}
              </View>

              {/* Uploaded Agreements & KYC Documents List */}
              <View style={styles.cleanCard}>
                <Text style={styles.accentIdTitle}>
                  Uploaded Agreements & Documents (
                  {(vendor.documents || []).length})
                </Text>

                {!vendor.documents || vendor.documents.length === 0 ? (
                  <Text style={styles.emptyMutedText}>
                    No agreement PDF or KYC documents uploaded yet.
                  </Text>
                ) : (
                  vendor.documents.map(doc => {
                    const isVerified = doc.status === 'Verified';
                    const isCorrection = doc.status === 'Correction Needed';
                    const docFileUrl =
                      doc.driveUrl || doc.fileUrl || vendor.agreement_url;

                    return (
                      <View key={doc.id} style={styles.docItemCard}>
                        <View style={styles.cardTopSplit}>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.docItemTitle}>{doc.title}</Text>
                            <Text style={styles.docItemMeta}>
                              Ref: {doc.docNumber} • {doc.fileName}
                              {doc.fileSize
                                ? ` (${formatFileSize(doc.fileSize)})`
                                : ''}
                            </Text>
                          </View>
                          <View
                            style={[
                              styles.statusChip,
                              {
                                backgroundColor: isVerified
                                  ? Colors.emeraldLight
                                  : isCorrection
                                    ? Colors.roseLight
                                    : Colors.amberLight,
                              },
                            ]}
                          >
                            <Text
                              style={[
                                styles.statusChipText,
                                {
                                  color: isVerified
                                    ? Colors.emeraldDark
                                    : isCorrection
                                      ? Colors.roseDark
                                      : Colors.amberDark,
                                },
                              ]}
                            >
                              {doc.status}
                            </Text>
                          </View>
                        </View>

                        {doc.remarks ? (
                          <Text style={styles.docRemarkText}>
                            Remark: {doc.remarks}
                          </Text>
                        ) : null}

                        {(docFileUrl || doc.driveFolderUrl) && (
                          <View style={styles.docLinkRow}>
                            {docFileUrl && (
                              <TouchableOpacity
                                style={styles.docLinkPill}
                                onPress={() => Linking.openURL(docFileUrl)}
                              >
                                <Ionicons
                                  name="open-outline"
                                  size={14}
                                  color={Colors.brandBlue}
                                />
                                <Text style={styles.docLinkPillText}>
                                  Open PDF in Drive
                                </Text>
                              </TouchableOpacity>
                            )}
                            {doc.driveFolderUrl && (
                              <TouchableOpacity
                                style={styles.docLinkPillMuted}
                                onPress={() =>
                                  Linking.openURL(doc.driveFolderUrl!)
                                }
                              >
                                <Ionicons
                                  name="folder-open-outline"
                                  size={14}
                                  color={Colors.navyDeep}
                                />
                                <Text style={styles.docLinkPillMutedText}>
                                  Drive Folder
                                </Text>
                              </TouchableOpacity>
                            )}
                          </View>
                        )}

                        {canEdit && (
                          <>
                            <View style={[styles.pillDualRow, { marginTop: 10 }]}>
                              <TouchableOpacity
                                style={[styles.secondaryPillBtn, { height: 40 }]}
                                onPress={() =>
                                  setDocCorrectionTargetId(
                                    docCorrectionTargetId === doc.id
                                      ? null
                                      : doc.id
                                  )
                                }
                              >
                                <Text style={styles.secondaryPillText}>
                                  Needs Correction
                                </Text>
                              </TouchableOpacity>

                              <TouchableOpacity
                                style={[
                                  styles.primaryPillBtn,
                                  {
                                    height: 40,
                                    backgroundColor: Colors.emeraldDark,
                                  },
                                ]}
                                onPress={() =>
                                  handleDocStatusChange(doc.id, 'Verified')
                                }
                              >
                                <Ionicons
                                  name="checkmark-circle"
                                  size={15}
                                  color={Colors.white}
                                />
                                <Text style={styles.primaryPillText}>
                                  Mark Verified
                                </Text>
                              </TouchableOpacity>
                            </View>

                            {docCorrectionTargetId === doc.id && (
                              <View style={styles.inlineActionBox}>
                                <TextInput
                                  style={styles.input}
                                  value={docRemarkDraft}
                                  onChangeText={setDocRemarkDraft}
                                  placeholder="Enter correction note for vendor..."
                                  placeholderTextColor={Colors.textMuted}
                                />
                                <TouchableOpacity
                                  style={[
                                    styles.primaryPillBtn,
                                    {
                                      height: 40,
                                      flex: 0,
                                      backgroundColor: Colors.brandOrange,
                                    },
                                  ]}
                                  onPress={() =>
                                    handleDocStatusChange(
                                      doc.id,
                                      'Correction Needed',
                                      docRemarkDraft.trim()
                                    )
                                  }
                                >
                                  <Text style={styles.primaryPillText}>
                                    Save Correction Note
                                  </Text>
                                </TouchableOpacity>
                              </View>
                            )}
                          </>
                        )}
                      </View>
                    );
                  })
                )}
              </View>
            </View>
          )}

          {/* =============================================================== */}
          {/* TAB 4: EDITABLE BASIC PROFILE & FLEET                           */}
          {/* =============================================================== */}
          {activeTab === 'profile' && (
            <View style={styles.sectionStack}>
              <View style={styles.cleanCard}>
                <Text style={styles.accentIdTitle}>
                  Business & Contact Details
                </Text>

                <Text style={styles.label}>COMPANY / TRADE NAME *</Text>
                <TextInput
                  style={[
                    styles.input,
                    profileErrors.tradeName && styles.inputError,
                  ]}
                  value={tradeName}
                  onChangeText={t => {
                    setTradeName(t);
                    clearProfileError('tradeName');
                  }}
                  editable={canEdit}
                />
                {profileErrors.tradeName && (
                  <Text style={styles.fieldErrorText}>
                    {profileErrors.tradeName}
                  </Text>
                )}

                <Text style={styles.label}>OWNER / CONTACT NAME *</Text>
                <TextInput
                  style={[
                    styles.input,
                    profileErrors.ownerName && styles.inputError,
                  ]}
                  value={ownerName}
                  onChangeText={t => {
                    setOwnerName(t);
                    clearProfileError('ownerName');
                  }}
                  editable={canEdit}
                />
                {profileErrors.ownerName && (
                  <Text style={styles.fieldErrorText}>
                    {profileErrors.ownerName}
                  </Text>
                )}

                <Text style={styles.label}>LEGAL ENTITY NAME</Text>
                <TextInput
                  style={styles.input}
                  value={legalName}
                  onChangeText={setLegalName}
                  editable={canEdit}
                />

                <Text style={styles.label}>BUSINESS TYPE</Text>
                <View style={styles.chipsRow}>
                  {BUSINESS_TYPES.map(bt => (
                    <TouchableOpacity
                      key={bt}
                      disabled={!canEdit}
                      style={[
                        styles.pillChip,
                        businessType === bt && styles.pillChipActive,
                      ]}
                      onPress={() => setBusinessType(bt)}
                    >
                      <Text
                        style={[
                          styles.pillChipText,
                          businessType === bt && styles.pillChipTextActive,
                        ]}
                      >
                        {bt}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <View style={styles.twoColRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.label}>EMAIL</Text>
                    <TextInput
                      style={[
                        styles.input,
                        profileErrors.email && styles.inputError,
                      ]}
                      value={email}
                      onChangeText={t => {
                        setEmail(t);
                        clearProfileError('email');
                      }}
                      editable={canEdit}
                      keyboardType="email-address"
                      autoCapitalize="none"
                    />
                    {profileErrors.email && (
                      <Text style={styles.fieldErrorText}>
                        {profileErrors.email}
                      </Text>
                    )}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.label}>ALT. PHONE</Text>
                    <TextInput
                      style={[
                        styles.input,
                        profileErrors.alternateMobile && styles.inputError,
                      ]}
                      value={alternateMobile}
                      onChangeText={t => {
                        setAlternateMobile(t.replace(/\D/g, '').slice(0, 10));
                        clearProfileError('alternateMobile');
                      }}
                      editable={canEdit}
                      keyboardType="number-pad"
                      maxLength={10}
                    />
                    {profileErrors.alternateMobile && (
                      <Text style={styles.fieldErrorText}>
                        {profileErrors.alternateMobile}
                      </Text>
                    )}
                  </View>
                </View>

                <Text style={styles.label}>GSTIN</Text>
                <TextInput
                  style={[
                    styles.input,
                    profileErrors.gstNumber && styles.inputError,
                  ]}
                  value={gstNumber}
                  onChangeText={t => {
                    setGstNumber(
                      t
                        .replace(/[^a-zA-Z0-9]/g, '')
                        .toUpperCase()
                        .slice(0, 15)
                    );
                    clearProfileError('gstNumber');
                  }}
                  editable={canEdit}
                  autoCapitalize="characters"
                  maxLength={15}
                />
                {profileErrors.gstNumber && (
                  <Text style={styles.fieldErrorText}>
                    {profileErrors.gstNumber}
                  </Text>
                )}

                <Text style={styles.label}>REGISTERED BUSINESS ADDRESS *</Text>
                <TextInput
                  style={[
                    styles.input,
                    { minHeight: 64, textAlignVertical: 'top' },
                    profileErrors.registeredAddress && styles.inputError,
                  ]}
                  value={registeredAddress}
                  onChangeText={t => {
                    setRegisteredAddress(t);
                    clearProfileError('registeredAddress');
                  }}
                  editable={canEdit}
                  multiline
                />
                {profileErrors.registeredAddress && (
                  <Text style={styles.fieldErrorText}>
                    {profileErrors.registeredAddress}
                  </Text>
                )}

                <View style={styles.twoColRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.label}>BASE CITY *</Text>
                    <TouchableOpacity
                      style={[
                        styles.input,
                        styles.citySelectTrigger,
                        !canEdit && { opacity: 0.7 },
                        profileErrors.baseCity && styles.inputError,
                      ]}
                      disabled={!canEdit}
                      onPress={() => setCityPickerVisible(true)}
                      activeOpacity={0.8}
                    >
                      <Text
                        style={
                          baseCity
                            ? styles.citySelectValue
                            : styles.citySelectPlaceholder
                        }
                        numberOfLines={1}
                      >
                        {baseCity || 'Select City'}
                      </Text>
                      <Ionicons
                        name="chevron-down"
                        size={16}
                        color={Colors.textSecondary}
                      />
                    </TouchableOpacity>
                    {profileErrors.baseCity && (
                      <Text style={styles.fieldErrorText}>
                        {profileErrors.baseCity}
                      </Text>
                    )}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.label}>PINCODE</Text>
                    <TextInput
                      style={[
                        styles.input,
                        profileErrors.pincode && styles.inputError,
                      ]}
                      value={pincode}
                      onChangeText={t => {
                        setPincode(t.replace(/\D/g, '').slice(0, 6));
                        clearProfileError('pincode');
                      }}
                      editable={canEdit}
                      keyboardType="number-pad"
                      maxLength={6}
                    />
                    {profileErrors.pincode && (
                      <Text style={styles.fieldErrorText}>
                        {profileErrors.pincode}
                      </Text>
                    )}
                  </View>
                </View>

                <View style={styles.stateLabelRow}>
                  <Text style={[styles.label, { marginBottom: 0 }]}>STATE</Text>
                  {stateName ? (
                    <View style={styles.autoBadge}>
                      <Text style={styles.autoBadgeText}>AUTO</Text>
                    </View>
                  ) : null}
                </View>
                <TextInput
                  style={[styles.input, styles.autoStateInput]}
                  value={stateName}
                  editable={false}
                  placeholder="Auto-fills when Base City is selected"
                  placeholderTextColor={Colors.textMuted}
                />

                <Text style={styles.label}>PARTNER TIER</Text>
                <View style={styles.chipsRow}>
                  {['Bronze Vendor', 'Silver Vendor', 'Gold Vendor'].map(t => (
                    <TouchableOpacity
                      key={t}
                      disabled={!canEdit}
                      style={[
                        styles.pillChip,
                        tier === t && styles.pillChipActive,
                      ]}
                      onPress={() => setTier(t)}
                    >
                      <Text
                        style={[
                          styles.pillChipText,
                          tier === t && styles.pillChipTextActive,
                        ]}
                      >
                        {t}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <View style={styles.twoColRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.label}>DEPOSIT TARGET (₹)</Text>
                    <TextInput
                      style={[
                        styles.input,
                        profileErrors.depositReq && styles.inputError,
                      ]}
                      value={depositReq}
                      onChangeText={t => {
                        setDepositReq(t.replace(/\D/g, ''));
                        clearProfileError('depositReq');
                      }}
                      editable={canEdit}
                      keyboardType="number-pad"
                    />
                    {profileErrors.depositReq && (
                      <Text style={styles.fieldErrorText}>
                        {profileErrors.depositReq}
                      </Text>
                    )}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.label}>DEPOSIT PAID (₹)</Text>
                    <TextInput
                      style={[
                        styles.input,
                        profileErrors.depositPaid && styles.inputError,
                      ]}
                      value={depositPaid}
                      onChangeText={t => {
                        setDepositPaid(t.replace(/\D/g, ''));
                        clearProfileError('depositPaid');
                      }}
                      editable={canEdit}
                      keyboardType="number-pad"
                    />
                    {profileErrors.depositPaid && (
                      <Text style={styles.fieldErrorText}>
                        {profileErrors.depositPaid}
                      </Text>
                    )}
                  </View>
                </View>
              </View>

              <View style={styles.cleanCard}>
                <Text style={styles.accentIdTitle}>Fleet & Crew Capacity</Text>

                <Text style={styles.label}>FLEET VEHICLES</Text>
                <View style={styles.chipsRow}>
                  {availableVehicleNames.map(vName => {
                    const active = selectedVehicles.includes(vName);
                    return (
                      <TouchableOpacity
                        key={vName}
                        disabled={!canEdit}
                        style={[
                          styles.pillChip,
                          active && styles.pillChipActive,
                        ]}
                        onPress={() =>
                          setSelectedVehicles(prev => {
                            if (prev.includes(vName)) {
                              return prev.length > 1
                                ? prev.filter(x => x !== vName)
                                : prev;
                            }
                            return [...prev, vName];
                          })
                        }
                      >
                        <Text
                          style={[
                            styles.pillChipText,
                            active && styles.pillChipTextActive,
                          ]}
                        >
                          {vName}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <View style={styles.crewStepperRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.crewStepperTitle}>
                      Packers Crew Size
                    </Text>
                    <Text style={styles.crewStepperSub}>
                      {crewCapacity} staff personnel
                    </Text>
                  </View>
                  <View style={styles.qtyStepper}>
                    <TouchableOpacity
                      disabled={!canEdit}
                      style={styles.qtyBtn}
                      onPress={() =>
                        setCrewCapacity(prev => Math.max(1, prev - 1))
                      }
                    >
                      <Ionicons
                        name="remove"
                        size={15}
                        color={Colors.navyDeep}
                      />
                    </TouchableOpacity>
                    <Text style={styles.qtyText}>{crewCapacity}</Text>
                    <TouchableOpacity
                      disabled={!canEdit}
                      style={styles.qtyBtn}
                      onPress={() => setCrewCapacity(prev => prev + 1)}
                    >
                      <Ionicons name="add" size={15} color={Colors.navyDeep} />
                    </TouchableOpacity>
                  </View>
                </View>

                <Text style={styles.label}>ELIGIBLE SERVICES</Text>
                <View style={styles.chipsRow}>
                  {SERVICE_OPTIONS.map(s => {
                    const active = selectedServices.includes(s);
                    return (
                      <TouchableOpacity
                        key={s}
                        disabled={!canEdit}
                        style={[
                          styles.pillChip,
                          active && styles.pillChipActive,
                        ]}
                        onPress={() =>
                          setSelectedServices(prev => {
                            if (prev.includes(s)) {
                              return prev.length > 1
                                ? prev.filter(x => x !== s)
                                : prev;
                            }
                            return [...prev, s];
                          })
                        }
                      >
                        <Text
                          style={[
                            styles.pillChipText,
                            active && styles.pillChipTextActive,
                          ]}
                        >
                          {s}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                {canEdit && profileSubmitError && (
                  <View style={styles.profileErrorBanner}>
                    <Ionicons
                      name="alert-circle"
                      size={16}
                      color={Colors.roseDark}
                    />
                    <Text style={styles.profileErrorBannerText}>
                      {profileSubmitError}
                    </Text>
                  </View>
                )}

                {canEdit && (
                  <TouchableOpacity
                    style={[
                      styles.primaryPillBtn,
                      { flex: 0, marginTop: 8 },
                      savingProfile && { opacity: 0.7 },
                    ]}
                    onPress={handleSaveProfile}
                    disabled={savingProfile}
                  >
                    {savingProfile ? (
                      <LoadingDots color={Colors.white} size={5} />
                    ) : (
                      <>
                        <Ionicons
                          name="save-outline"
                          size={17}
                          color={Colors.white}
                        />
                        <Text style={styles.primaryPillText}>
                          Save Business & Fleet Profile
                        </Text>
                      </>
                    )}
                  </TouchableOpacity>
                )}
              </View>
            </View>
          )}
        </ScrollView>
      </View>

      <CityPickerModal
        visible={cityPickerVisible}
        selectedCity={baseCity}
        title="Select Partner Base City"
        onSelect={item => {
          setBaseCity(item.city);
          setStateName(item.state);
          clearProfileError('baseCity');
        }}
        onClose={() => setCityPickerVisible(false)}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Colors.navyDeep,
  },
  topHero: {
    backgroundColor: Colors.navyDeep,
    paddingHorizontal: 18,
    paddingBottom: 38,
  },
  topNavRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  headerBackBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCenterTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.white,
  },
  headerStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingLeft: 10,
    paddingRight: 4,
    paddingVertical: 4,
    borderRadius: 999,
  },
  headerStatusPillText: {
    fontSize: 11,
    fontWeight: '800',
  },
  headerStatusCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: Colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroIdentityBlock: {
    alignItems: 'center',
  },
  heroCompanyName: {
    fontSize: 17,
    fontWeight: '800',
    color: Colors.white,
  },
  heroMetaLine: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.75)',
    marginTop: 2,
    fontWeight: '500',
  },
  sheetOuter: {
    flex: 1,
    backgroundColor: Colors.surface,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    marginTop: -12,
    paddingTop: 28,
  },
  floatingRingWrap: {
    position: 'absolute',
    top: -30,
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 10,
  },
  floatingRingOuter: {
    width: 62,
    height: 62,
    borderRadius: 31,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    ...Shadows.card,
  },
  floatingRingInner: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: Colors.navyDeep,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  floatingRingValue: {
    fontSize: 13,
    fontWeight: '900',
    color: Colors.white,
    lineHeight: 15,
  },
  floatingRingLabel: {
    fontSize: 8,
    fontWeight: '700',
    color: Colors.amberGold,
    textTransform: 'uppercase',
  },
  sheetHandle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.border,
    alignSelf: 'center',
    marginTop: 8,
    marginBottom: 12,
  },
  tabBar: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    gap: 6,
    marginBottom: 10,
  },
  tabPill: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: Colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  tabPillActive: {
    backgroundColor: Colors.navyDeep,
    borderColor: Colors.navyDeep,
  },
  tabPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  tabPillTextActive: {
    color: Colors.white,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 38,
  },
  sectionStack: {
    gap: 14,
  },
  toastBanner: {
    backgroundColor: Colors.emeraldLight,
    borderWidth: 1,
    borderColor: Colors.emerald,
    borderRadius: 12,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  toastText: {
    color: Colors.emeraldDark,
    fontSize: 12,
    fontWeight: '700',
    flex: 1,
  },
  readOnlyBanner: {
    backgroundColor: Colors.amberLight,
    borderWidth: 1,
    borderColor: Colors.amberBorder,
    borderRadius: 12,
    padding: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  readOnlyText: {
    flex: 1,
    fontSize: 11,
    color: Colors.bronzeBadgeText,
    fontWeight: '600',
  },
  cleanCard: {
    backgroundColor: Colors.surface,
    borderRadius: 16,
    padding: 15,
    borderWidth: 1,
    borderColor: Colors.border,
    ...Shadows.subtle,
  },
  cardTopSplit: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 10,
  },
  accentIdTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.brandOrange,
  },
  statusChip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  statusChipText: {
    fontSize: 10,
    fontWeight: '800',
  },
  dualColGrid: {
    flexDirection: 'row',
    gap: 12,
  },
  dualColItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  miniCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dualColLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.textMuted,
  },
  dualColVal: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.textPrimary,
    marginTop: 2,
    lineHeight: 16,
  },
  dashedDivider: {
    borderBottomWidth: 1,
    borderStyle: 'dashed',
    borderBottomColor: Colors.border,
    marginVertical: 12,
  },
  approvedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: Colors.emeraldLight,
    borderRadius: 12,
    padding: 10,
  },
  approvedTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.emeraldDark,
  },
  approvedSub: {
    fontSize: 11,
    color: Colors.emeraldDark,
    marginTop: 1,
  },
  pillDualRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  secondaryPillBtn: {
    flex: 1,
    height: 46,
    borderRadius: 999,
    backgroundColor: Colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 12,
  },
  secondaryPillText: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  primaryPillBtn: {
    flex: 1.25,
    height: 46,
    borderRadius: 999,
    backgroundColor: Colors.brandBlue,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 14,
  },
  primaryPillText: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.white,
  },
  btnInnerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  inlineActionBox: {
    marginTop: 12,
    padding: 12,
    borderRadius: 14,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  suspendReasonBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.roseLight,
    borderRadius: 10,
    padding: 10,
    marginBottom: 10,
  },
  suspendReasonText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    color: Colors.roseDark,
  },
  credentialsBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surfaceMuted,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  credCol: {
    flex: 1,
  },
  credDivider: {
    width: 1,
    height: 44,
    backgroundColor: Colors.border,
    marginHorizontal: 12,
  },
  credLabel: {
    fontSize: 9,
    fontWeight: '800',
    color: Colors.textMuted,
    letterSpacing: 0.4,
  },
  credValue: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.textPrimary,
    marginTop: 2,
  },
  credOtpValue: {
    fontSize: 16,
    fontWeight: '900',
    color: Colors.brandBlue,
    letterSpacing: 2,
    marginTop: 1,
  },
  inlineLink: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.brandBlue,
    marginTop: 4,
  },
  sessionMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: Colors.background,
    borderRadius: 12,
    padding: 10,
    marginTop: 10,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  sessionMetaTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  sessionMetaSub: {
    fontSize: 11,
    color: Colors.textSecondary,
    marginTop: 1,
  },
  forceLogoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 10,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: Colors.brandBlueLight,
  },
  forceLogoutText: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.brandBlue,
  },
  requestMsgPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.brandBlueLight,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: Colors.brandBlueSoft,
  },
  requestMsgText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    color: Colors.brandBlueDark,
  },
  pdfDropZone: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: Colors.surfaceMuted,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: Colors.brandBlue,
    borderRadius: 14,
    padding: 12,
  },
  pdfDropZoneSelected: {
    borderColor: Colors.emerald,
    backgroundColor: Colors.surface,
  },
  pdfIconCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pdfTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  pdfSub: {
    fontSize: 11,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  docItemCard: {
    backgroundColor: Colors.background,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 10,
  },
  docItemTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  docItemMeta: {
    fontSize: 11,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  docRemarkText: {
    fontSize: 11,
    color: Colors.roseDark,
    fontWeight: '600',
    marginTop: 6,
  },
  docLinkRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 8,
  },
  docLinkPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: Colors.brandBlueLight,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  docLinkPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.brandBlue,
  },
  docLinkPillMuted: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  docLinkPillMutedText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.navyDeep,
  },
  label: {
    fontSize: 10,
    fontWeight: '800',
    color: Colors.textSecondary,
    marginBottom: 6,
    letterSpacing: 0.4,
  },
  input: {
    backgroundColor: Colors.surfaceMuted,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textPrimary,
    marginBottom: 10,
  },
  twoColRow: {
    flexDirection: 'row',
    gap: 10,
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
    marginBottom: 12,
  },
  pillChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: Colors.surfaceMuted,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  pillChipActive: {
    backgroundColor: Colors.navyDeep,
    borderColor: Colors.navyDeep,
  },
  pillChipText: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  pillChipTextActive: {
    color: Colors.white,
    fontWeight: '700',
  },
  crewStepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.surfaceMuted,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 12,
  },
  crewStepperTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  crewStepperSub: {
    fontSize: 11,
    color: Colors.textSecondary,
  },
  qtyStepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.surface,
    borderRadius: 999,
    padding: 4,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  qtyBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: Colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qtyText: {
    minWidth: 22,
    textAlign: 'center',
    fontSize: 14,
    fontWeight: '800',
    color: Colors.navyDeep,
  },
  relatedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 9,
    borderTopWidth: 1,
    borderTopColor: Colors.borderSubtle,
    gap: 8,
  },
  relatedTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  relatedSub: {
    fontSize: 11,
    color: Colors.textMuted,
    marginTop: 1,
  },
  relatedVal: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.navyDeep,
  },
  emptyMutedText: {
    fontSize: 12,
    color: Colors.textMuted,
    paddingVertical: 6,
  },
  citySelectTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  citySelectValue: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.textPrimary,
    flex: 1,
  },
  citySelectPlaceholder: {
    fontSize: 14,
    fontWeight: '500',
    color: Colors.textMuted,
    flex: 1,
  },
  stateLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 6,
  },
  autoBadge: {
    backgroundColor: Colors.emeraldLight,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 4,
  },
  autoBadgeText: {
    fontSize: 9,
    fontWeight: '800',
    color: Colors.emeraldDark,
    letterSpacing: 0.4,
  },
  autoStateInput: {
    backgroundColor: Colors.background,
    color: Colors.navyDeep,
  },
  inputError: {
    borderColor: Colors.rose,
    backgroundColor: '#FFF5F5',
  },
  fieldErrorText: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.roseDark,
    marginTop: -6,
    marginBottom: 8,
  },
  profileErrorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.roseLight,
    borderWidth: 1,
    borderColor: Colors.rose,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginTop: 8,
  },
  profileErrorBannerText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: Colors.roseDark,
  },
});
