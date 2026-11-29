import React, { useState } from 'react';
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
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { AppHeader } from '../../src/components/AppHeader';
import { LoadingDots } from '../../src/components/LoadingDots';
import { CompanyLogo } from '../../src/components/CompanyLogo';
import { useAdminStore } from '../../src/store/adminStore';
import { uploadPartnerAgreementToDrive } from '../../src/services/sheetsApi';
import { Colors, Shadows } from '../../src/theme/colors';
import {
  DocumentVerificationStatus,
  OnboardingStatus,
  PartnerDocument,
} from '../../src/types/models';

function extractDriveFolderId(rawInput: string): string {
  const trimmed = rawInput.trim();
  if (!trimmed) return '';
  const match = trimmed.match(/\/folders\/([a-zA-Z0-9_-]+)/);
  if (match && match[1]) return match[1];
  const idParamMatch = trimmed.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (idParamMatch && idParamMatch[1]) return idParamMatch[1];
  return trimmed;
}

function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

async function readPickedAssetAsBase64(
  asset: DocumentPicker.DocumentPickerAsset
): Promise<string> {
  if (asset.base64) {
    return asset.base64.replace(/^data:[^;]+;base64,/, '');
  }
  if (asset.uri && asset.uri.startsWith('data:')) {
    const idx = asset.uri.indexOf(';base64,');
    if (idx !== -1) {
      return asset.uri.slice(idx + 8);
    }
  }
  try {
    const fsFile = new File(asset.uri);
    const b64 = await fsFile.base64();
    if (b64) return b64;
  } catch {
    // Fallback to fetch + FileReader for web/blob URIs
  }
  const resp = await fetch(asset.uri);
  const blob = await resp.blob();
  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = String(reader.result || '');
      resolve(result.replace(/^data:[^;]+;base64,/, ''));
    };
    reader.onerror = () => reject(new Error('Failed to read PDF file.'));
    reader.readAsDataURL(blob);
  });
}

/**
 * 5-Stage Partner Lifecycle & Admin Verification / Approval Screen
 * 1) Business Details Check
 * 2) Document Submission Review
 * 3) Admin Verification
 * 4) Admin Approval (Approve / Reject / Request Corrections)
 * 5) Partner Activation (Login Access & Order acceptance)
 */
export default function PartnerDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();

  const vendors = useAdminStore(state => state.vendors);
  const orders = useAdminStore(state => state.orders);
  const transactions = useAdminStore(state => state.transactions);
  const updatePartnerProfile = useAdminStore(
    state => state.updatePartnerProfile
  );
  const reviewPartnerDocument = useAdminStore(
    state => state.reviewPartnerDocument
  );
  const approvePartner = useAdminStore(state => state.approvePartner);
  const rejectPartner = useAdminStore(state => state.rejectPartner);
  const requestPartnerCorrections = useAdminStore(
    state => state.requestPartnerCorrections
  );
  const togglePartnerActiveStatus = useAdminStore(
    state => state.togglePartnerActiveStatus
  );
  const regeneratePartnerOtp = useAdminStore(
    state => state.regeneratePartnerOtp
  );
  const customApiUrl = useAdminStore(state => state.customApiUrl);

  const vendorId = Array.isArray(id) ? id[0] : id || 'VND001';
  const vendor =
    vendors.find(v => v.vendor_id === vendorId) || vendors[0];

  // Editable KYC fields
  const [name, setName] = useState(vendor.name);
  const [mobile, setMobile] = useState(vendor.mobile);
  const [ownerName, setOwnerName] = useState(vendor.owner_name || vendor.name);
  const [legalName, setLegalName] = useState(vendor.legal_name);
  const [tradeName, setTradeName] = useState(vendor.trade_name);
  const [tier, setTier] = useState(vendor.tier);
  const [depositReq, setDepositReq] = useState(
    String(vendor.security_deposit_required)
  );
  const [depositPaid, setDepositPaid] = useState(
    String(vendor.security_deposit_paid)
  );

  // Correction & Rejection input states
  const [showCorrectionInput, setShowCorrectionInput] = useState(false);
  const [correctionNote, setCorrectionNote] = useState(
    vendor.correction_remarks || ''
  );
  const [showRejectInput, setShowRejectInput] = useState(false);
  const [rejectReason, setRejectReason] = useState(vendor.admin_notes || '');

  // Partner Agreement Upload state (outside onboarding form)
  const [agreementRef, setAgreementRef] = useState('');
  const [pickedPdf, setPickedPdf] =
    useState<DocumentPicker.DocumentPickerAsset | null>(null);
  const [driveFolderInput, setDriveFolderInput] = useState('');
  const [showDriveFolderConfig, setShowDriveFolderConfig] = useState(false);
  const [isUploadingAgreement, setIsUploadingAgreement] = useState(false);

  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const partnerOrders = orders.filter(o => o.vendor_id === vendor.vendor_id);
  const partnerTxns = transactions.filter(
    t => t.vendor_id === vendor.vendor_id
  );

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3500);
  };

  const handleSaveProfile = async () => {
    await updatePartnerProfile(vendor.vendor_id, {
      name: name.trim(),
      owner_name: ownerName.trim(),
      mobile: mobile.replace(/\D/g, ''),
      legal_name: legalName.trim(),
      trade_name: tradeName.trim(),
      tier,
      security_deposit_required: Number(depositReq) || 30000,
      security_deposit_paid: Number(depositPaid) || 0,
    });
    showToast('Business details and deposit settings saved!');
  };

  const handleDocStatusChange = async (
    docId: string,
    status: DocumentVerificationStatus,
    remarks?: string
  ) => {
    await reviewPartnerDocument(vendor.vendor_id, docId, status, remarks);
    showToast(`Document marked as ${status}`);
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

  const handleUploadPartnerAgreement = async () => {
    if (isUploadingAgreement) return;

    let targetAsset = pickedPdf;
    if (!targetAsset) {
      targetAsset = await handlePickAgreementPdf();
      if (!targetAsset) return;
    }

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

      const resolvedFileUrl = driveRes.fileUrl || driveRes.driveUrl;
      const newDoc: PartnerDocument = {
        id: docId,
        category: 'business',
        title: 'Partner Agreement',
        docNumber,
        fileName,
        status: 'Pending',
        uploadedAt: new Date().toISOString(),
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
        ...(resolvedFileUrl ? { agreement_url: resolvedFileUrl } : {}),
      });

      setAgreementRef('');
      setPickedPdf(null);

      if (driveRes.success) {
        showToast(
          `Partner Agreement PDF uploaded to Google Drive (${
            driveRes.folderName || 'PackerSolutions Partner Agreements'
          })!`
        );
      } else {
        showToast(
          `Saved locally (${
            driveRes.error || 'Deploy updated Apps Script for Drive upload'
          })`
        );
      }
    } catch (err: any) {
      Alert.alert(
        'Upload Failed',
        err?.message || 'Could not upload Partner Agreement PDF.'
      );
    } finally {
      setIsUploadingAgreement(false);
    }
  };

  const [actionLoading, setActionLoading] = useState<'approve' | 'correct' | 'reject' | null>(null);

  const handleApprovePartner = async () => {
    if (actionLoading) return;
    setActionLoading('approve');
    try {
      await approvePartner(vendor.vendor_id, {
        tier,
        depositReq: Number(depositReq) || 30000,
        depositPaid: Number(depositPaid) || 0,
        adminNotes: 'Approved. All documents, capability and KYC verified.',
      });
      showToast(
        `Partner Approved & Activated! Login access enabled on +91 ${vendor.mobile}.`
      );
    } catch (err: any) {
      showToast(err?.message || 'Failed to approve partner.');
    } finally {
      setActionLoading(null);
    }
  };

  const handleRequestCorrections = async () => {
    if (actionLoading) return;
    if (!correctionNote.trim()) {
      showToast('Please enter correction remarks for the partner.');
      return;
    }
    setActionLoading('correct');
    try {
      await requestPartnerCorrections(vendor.vendor_id, correctionNote.trim());
      setShowCorrectionInput(false);
      showToast('Correction request sent to partner. Login access held.');
    } finally {
      setActionLoading(null);
    }
  };

  const handleRejectPartner = async () => {
    if (actionLoading) return;
    if (!rejectReason.trim()) {
      showToast('Please enter rejection reason.');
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

  const handleRotateOtp = async () => {
    const code = await regeneratePartnerOtp(vendor.vendor_id);
    showToast(`New 4-Digit Login OTP generated: ${code}`);
  };

  const status: OnboardingStatus =
    vendor.onboarding_status || (vendor.active ? 'Approved' : 'Pending Verification');

  const getStatusBadgeStyle = () => {
    switch (status) {
      case 'Approved':
        return { bg: '#ECFDF5', text: Colors.emeraldDark, border: '#A7F3D0' };
      case 'Pending Verification':
        return { bg: '#FFFBEB', text: '#B45309', border: '#FDE68A' };
      case 'Correction Requested':
        return { bg: '#FFF7ED', text: '#C2410C', border: '#FED7AA' };
      case 'Rejected':
        return { bg: '#FEF2F2', text: Colors.roseDark, border: '#FECACA' };
      default:
        return { bg: '#F1F5F9', text: Colors.navyDeep, border: Colors.border };
    }
  };

  const badgeStyle = getStatusBadgeStyle();

  return (
    <KeyboardAvoidingView style={styles.screen} behavior="padding">
      <AppHeader
        title="Partner KYC & Verification"
        subtitle={`${vendor.name} • ${vendor.vendor_id}`}
        showBack
      />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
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

        {/* Top Hero Banner with Company Logo & Status */}
        <View style={styles.heroBanner}>
          <CompanyLogo size={52} elevated />
          <View style={{ flex: 1 }}>
            <Text style={styles.heroTitle}>{vendor.trade_name || vendor.name}</Text>
            <Text style={styles.heroSub}>
              ID: {vendor.vendor_id} • {vendor.tier}
            </Text>
            <View style={styles.badgeRow}>
              <View
                style={[
                  styles.statusBadge,
                  {
                    backgroundColor: badgeStyle.bg,
                    borderColor: badgeStyle.border,
                  },
                ]}
              >
                <Text
                  style={[styles.statusBadgeText, { color: badgeStyle.text }]}
                >
                  {status}
                </Text>
              </View>

              <View
                style={[
                  styles.statusBadge,
                  {
                    backgroundColor: vendor.active ? '#ECFDF5' : '#FEF2F2',
                    borderColor: vendor.active ? '#A7F3D0' : '#FECACA',
                  },
                ]}
              >
                <Text
                  style={[
                    styles.statusBadgeText,
                    {
                      color: vendor.active
                        ? Colors.emeraldDark
                        : Colors.roseDark,
                    },
                  ]}
                >
                  {vendor.active ? 'Login Active' : 'Login Locked'}
                </Text>
              </View>
            </View>
          </View>
        </View>

        {/* 4-Stage Onboarding Progress Tracker */}
        <View style={styles.card}>
          <Text style={styles.cardSectionLabel}>
            ONBOARDING LIFECYCLE PROGRESS
          </Text>
          <View style={styles.lifecycleRow}>
            {[
              {
                stage: 1,
                title: 'Business Details',
                isDone: true,
                current: false,
              },
              {
                stage: 2,
                title: 'Admin Verification',
                isDone: status === 'Approved',
                current: status === 'Pending Verification',
              },
              {
                stage: 3,
                title: 'Admin Approval',
                isDone: status === 'Approved',
                current:
                  status === 'Pending Verification' ||
                  status === 'Correction Requested',
              },
              {
                stage: 4,
                title: 'Partner Activation',
                isDone: status === 'Approved' && vendor.active,
                current: status === 'Approved' && !vendor.active,
              },
            ].map(item => (
              <View key={item.stage} style={styles.lifecycleItem}>
                <View
                  style={[
                    styles.lifecycleCircle,
                    item.isDone && styles.lifecycleCircleDone,
                    item.current && styles.lifecycleCircleCurrent,
                  ]}
                >
                  {item.isDone ? (
                    <Ionicons name="checkmark" size={13} color="#FFFFFF" />
                  ) : (
                    <Text
                      style={[
                        styles.lifecycleNum,
                        item.current && styles.lifecycleNumCurrent,
                      ]}
                    >
                      {item.stage}
                    </Text>
                  )}
                </View>
                <Text
                  style={[
                    styles.lifecycleText,
                    item.isDone && styles.lifecycleTextDone,
                    item.current && styles.lifecycleTextCurrent,
                  ]}
                  numberOfLines={1}
                >
                  {item.title}
                </Text>
              </View>
            ))}
          </View>
        </View>

        {/* STAGE 4: ADMIN APPROVAL DECISION PANEL */}
        <View
          style={[
            styles.card,
            {
              borderColor:
                status === 'Approved' ? Colors.emerald : Colors.amberGold,
              borderWidth: 1.5,
            },
          ]}
        >
          <View style={styles.cardHeader}>
            <MaterialCommunityIcons
              name="gavel"
              size={20}
              color={status === 'Approved' ? Colors.emeraldDark : Colors.amberGold}
            />
            <Text style={styles.cardTitle}>
              Stage 3: Admin Approval & Decision
            </Text>
          </View>

          {status === 'Approved' ? (
            <View style={styles.approvedNotice}>
              <Ionicons
                name="checkmark-circle"
                size={22}
                color={Colors.emeraldDark}
              />
              <View style={{ flex: 1 }}>
                <Text style={styles.approvedTitle}>
                  Partner Approved & Activated
                </Text>
                <Text style={styles.approvedSub}>
                  Reviewed by {vendor.reviewed_by || 'Admin'} on{' '}
                  {vendor.reviewed_at
                    ? new Date(vendor.reviewed_at).toLocaleDateString()
                    : 'System verification'}
                  . Partner can accept orders and sign in via mobile.
                </Text>
              </View>
            </View>
          ) : (
            <View>
              <Text style={styles.decisionExplainer}>
                Review the submitted business details, documents, and service
                capabilities below. Then choose an admin decision:
              </Text>

              <View style={styles.decisionBtnRow}>
                <TouchableOpacity
                  style={[styles.approveBtn, actionLoading === 'approve' && { opacity: 0.75 }]}
                  onPress={handleApprovePartner}
                  disabled={actionLoading !== null}
                  activeOpacity={0.88}
                >
                  {actionLoading === 'approve' ? (
                    <LoadingDots color="#FFFFFF" size={6} />
                  ) : (
                    <>
                      <Ionicons name="checkmark-done" size={18} color="#FFFFFF" />
                      <Text style={styles.approveBtnText}>
                        Approve & Activate Partner
                      </Text>
                    </>
                  )}
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.correctionBtn}
                  onPress={() => {
                    setShowCorrectionInput(!showCorrectionInput);
                    setShowRejectInput(false);
                  }}
                  activeOpacity={0.88}
                >
                  <Ionicons name="create-outline" size={16} color="#C2410C" />
                  <Text style={styles.correctionBtnText}>
                    Request Corrections
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.rejectBtn}
                  onPress={() => {
                    setShowRejectInput(!showRejectInput);
                    setShowCorrectionInput(false);
                  }}
                  activeOpacity={0.88}
                >
                  <Ionicons name="close-circle-outline" size={16} color={Colors.roseDark} />
                  <Text style={styles.rejectBtnText}>Reject</Text>
                </TouchableOpacity>
              </View>

              {/* Request Corrections Form */}
              {showCorrectionInput && (
                <View style={styles.actionFormBox}>
                  <Text style={styles.actionFormLabel}>
                    CORRECTION REMARKS (SHOWN TO PARTNER):
                  </Text>
                  <TextInput
                    style={[styles.input, { minHeight: 60 }]}
                    value={correctionNote}
                    onChangeText={setCorrectionNote}
                    placeholder="Specify which document or information requires re-submission..."
                    placeholderTextColor={Colors.textMuted}
                    multiline
                  />
                  <TouchableOpacity
                    style={[styles.sendCorrectionBtn, actionLoading === 'correct' && { opacity: 0.75 }]}
                    onPress={handleRequestCorrections}
                    disabled={actionLoading !== null}
                  >
                    {actionLoading === 'correct' ? (
                      <LoadingDots color="#FFFFFF" size={6} />
                    ) : (
                      <>
                        <Ionicons name="paper-plane" size={16} color="#FFFFFF" />
                        <Text style={styles.sendCorrectionBtnText}>
                          Send Correction Request
                        </Text>
                      </>
                    )}
                  </TouchableOpacity>
                </View>
              )}

              {/* Reject Application Form */}
              {showRejectInput && (
                <View style={[styles.actionFormBox, { borderColor: '#FECACA' }]}>
                  <Text style={[styles.actionFormLabel, { color: Colors.roseDark }]}>
                    REASON FOR REJECTION:
                  </Text>
                  <TextInput
                    style={[styles.input, { minHeight: 60 }]}
                    value={rejectReason}
                    onChangeText={setRejectReason}
                    placeholder="Enter official reason for rejecting onboarding..."
                    placeholderTextColor={Colors.textMuted}
                    multiline
                  />
                  <TouchableOpacity
                    style={[styles.sendRejectBtn, actionLoading === 'reject' && { opacity: 0.75 }]}
                    onPress={handleRejectPartner}
                    disabled={actionLoading !== null}
                  >
                    {actionLoading === 'reject' ? (
                      <LoadingDots color="#FFFFFF" size={6} />
                    ) : (
                      <>
                        <Ionicons name="close" size={16} color="#FFFFFF" />
                        <Text style={styles.sendRejectBtnText}>
                          Confirm Rejection
                        </Text>
                      </>
                    )}
                  </TouchableOpacity>
                </View>
              )}
            </View>
          )}

          {vendor.correction_remarks && (
            <View style={styles.remarksBox}>
              <Text style={styles.remarksTitle}>Active Correction Request:</Text>
              <Text style={styles.remarksText}>{vendor.correction_remarks}</Text>
            </View>
          )}

          {vendor.admin_notes && (
            <View style={[styles.remarksBox, { backgroundColor: '#F8FAFC' }]}>
              <Text style={[styles.remarksTitle, { color: Colors.navyDeep }]}>
                Admin Review Notes:
              </Text>
              <Text style={styles.remarksText}>{vendor.admin_notes}</Text>
            </View>
          )}
        </View>

        {/* STAGE 5: PARTNER ACTIVATION & LOGIN CREDENTIALS */}
        <View style={styles.card}>
          <View style={styles.cardHeaderBetween}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <MaterialCommunityIcons
                name="cellphone-key"
                size={20}
                color={Colors.brandBlue}
              />
              <Text style={styles.cardTitle}>
                Stage 4: Partner Activation & Login
              </Text>
            </View>

            <TouchableOpacity
              style={[
                styles.toggleLockBtn,
                vendor.active ? styles.toggleLockActive : styles.toggleLockInactive,
              ]}
              onPress={() => togglePartnerActiveStatus(vendor.vendor_id)}
            >
              <Ionicons
                name={vendor.active ? 'lock-open' : 'lock-closed'}
                size={14}
                color={vendor.active ? Colors.emeraldDark : Colors.roseDark}
              />
              <Text
                style={[
                  styles.toggleLockText,
                  {
                    color: vendor.active
                      ? Colors.emeraldDark
                      : Colors.roseDark,
                  },
                ]}
              >
                {vendor.active ? 'Active' : 'Locked'}
              </Text>
            </TouchableOpacity>
          </View>

          <View style={styles.activationRow}>
            <View style={styles.activationCol}>
              <Text style={styles.activationKey}>REGISTERED LOGIN MOBILE</Text>
              <Text style={styles.activationVal}>+91 {vendor.mobile}</Text>
            </View>
            <View style={styles.activationCol}>
              <Text style={styles.activationKey}>4-DIGIT LOGIN OTP</Text>
              <Text style={styles.activationValHighlight}>
                {vendor.last_otp || '4829'}
              </Text>
            </View>
            <TouchableOpacity
              style={styles.otpRotateBtn}
              onPress={handleRotateOtp}
            >
              <Ionicons name="refresh" size={14} color="#FFFFFF" />
              <Text style={styles.otpRotateText}>New OTP</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.orderEligibilityBanner}>
            <Ionicons name="checkmark-circle" size={16} color={Colors.brandBlue} />
            <Text style={styles.eligibilityText}>
              {vendor.active
                ? `Authorized to accept orders in: ${(vendor.operating_locations || ['Coimbatore']).join(', ')}`
                : 'Partner login locked. Cannot accept or view orders.'}
            </Text>
          </View>
        </View>

        {/* PARTNER AGREEMENT & DOCUMENT VERIFICATION (Outside Progress Form) */}
        <View style={styles.card}>
          <View style={styles.cardHeaderBetween}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
              <MaterialCommunityIcons
                name="file-check-outline"
                size={20}
                color={Colors.brandBlue}
              />
              <Text style={styles.cardTitle}>
                Partner Agreement & Document Verification
              </Text>
            </View>
            <TouchableOpacity
              onPress={() => setShowDriveFolderConfig(prev => !prev)}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 4,
                backgroundColor: Colors.brandBlueLight,
                paddingHorizontal: 10,
                paddingVertical: 6,
                borderRadius: 999,
              }}
            >
              <Ionicons name="folder-open-outline" size={14} color={Colors.brandBlue} />
              <Text
                style={{
                  fontSize: 11,
                  fontWeight: '700',
                  color: Colors.brandBlue,
                }}
              >
                Drive Folder
              </Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.docCheckSub}>
            Select a Partner Agreement PDF file to upload directly to your Google
            Drive folder:
          </Text>

          {/* Upload Partner Agreement Box */}
          <View
            style={{
              backgroundColor: Colors.surfaceMuted,
              borderRadius: 12,
              padding: 12,
              marginBottom: 14,
              borderWidth: 1,
              borderColor: Colors.border,
            }}
          >
            <Text
              style={{
                fontSize: 11,
                fontWeight: '700',
                color: Colors.textSecondary,
                marginBottom: 8,
                letterSpacing: 0.4,
              }}
            >
              PARTNER AGREEMENT (PDF → GOOGLE DRIVE)
            </Text>

            {showDriveFolderConfig && (
              <View style={{ marginBottom: 10 }}>
                <Text
                  style={{
                    fontSize: 10,
                    fontWeight: '700',
                    color: Colors.textSecondary,
                    marginBottom: 4,
                  }}
                >
                  GOOGLE DRIVE FOLDER ID OR LINK (OPTIONAL)
                </Text>
                <TextInput
                  style={{
                    backgroundColor: Colors.surface,
                    borderWidth: 1,
                    borderColor: Colors.border,
                    borderRadius: 10,
                    paddingHorizontal: 12,
                    paddingVertical: 8,
                    fontSize: 12,
                    color: Colors.textPrimary,
                  }}
                  value={driveFolderInput}
                  onChangeText={setDriveFolderInput}
                  placeholder="Default: 'PackerSolutions Partner Agreements' folder"
                  placeholderTextColor={Colors.textMuted}
                  autoCapitalize="none"
                />
              </View>
            )}

            {/* PDF File Picker Trigger / Selected File Preview */}
            <TouchableOpacity
              onPress={handlePickAgreementPdf}
              disabled={isUploadingAgreement}
              activeOpacity={0.8}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                backgroundColor: Colors.surface,
                borderWidth: 1.5,
                borderStyle: 'dashed',
                borderColor: pickedPdf ? Colors.emerald : Colors.brandBlueSoft,
                borderRadius: 10,
                paddingHorizontal: 12,
                paddingVertical: 10,
                marginBottom: 10,
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                <MaterialCommunityIcons
                  name={pickedPdf ? 'file-pdf-box' : 'file-upload-outline'}
                  size={24}
                  color={pickedPdf ? Colors.roseDark : Colors.brandBlue}
                />
                <View style={{ flex: 1 }}>
                  <Text
                    style={{
                      fontSize: 13,
                      fontWeight: '700',
                      color: Colors.textPrimary,
                    }}
                    numberOfLines={1}
                  >
                    {pickedPdf ? pickedPdf.name : 'Tap to Choose PDF Agreement File'}
                  </Text>
                  <Text
                    style={{
                      fontSize: 11,
                      color: Colors.textSecondary,
                      marginTop: 1,
                    }}
                  >
                    {pickedPdf
                      ? `PDF Ready${
                          pickedPdf.size
                            ? ` • ${formatFileSize(pickedPdf.size)}`
                            : ''
                        } • Tap to change`
                      : 'Supports .pdf documents • Uploads to Google Drive folder'}
                  </Text>
                </View>
              </View>
              {pickedPdf ? (
                <TouchableOpacity
                  onPress={() => setPickedPdf(null)}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Ionicons
                    name="close-circle"
                    size={20}
                    color={Colors.textMuted}
                  />
                </TouchableOpacity>
              ) : (
                <View
                  style={{
                    backgroundColor: Colors.brandBlueLight,
                    paddingHorizontal: 10,
                    paddingVertical: 5,
                    borderRadius: 8,
                  }}
                >
                  <Text
                    style={{
                      fontSize: 11,
                      fontWeight: '700',
                      color: Colors.brandBlue,
                    }}
                  >
                    Browse PDF
                  </Text>
                </View>
              )}
            </TouchableOpacity>

            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
              <TextInput
                style={{
                  flex: 1,
                  backgroundColor: Colors.surface,
                  borderWidth: 1,
                  borderColor: Colors.border,
                  borderRadius: 10,
                  paddingHorizontal: 12,
                  paddingVertical: 9,
                  fontSize: 13,
                  color: Colors.textPrimary,
                }}
                value={agreementRef}
                onChangeText={setAgreementRef}
                placeholder="Agreement Ref No (e.g. AGR-2026-001)"
                placeholderTextColor={Colors.textMuted}
              />
              <TouchableOpacity
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  backgroundColor: Colors.brandBlue,
                  paddingHorizontal: 14,
                  paddingVertical: 10,
                  borderRadius: 10,
                  opacity: isUploadingAgreement ? 0.7 : 1,
                }}
                onPress={handleUploadPartnerAgreement}
                disabled={isUploadingAgreement}
              >
                {isUploadingAgreement ? (
                  <LoadingDots color="#FFFFFF" size={5} />
                ) : (
                  <>
                    <Ionicons
                      name="cloud-upload-outline"
                      size={16}
                      color="#FFFFFF"
                    />
                    <Text
                      style={{
                        color: '#FFFFFF',
                        fontSize: 12,
                        fontWeight: '700',
                      }}
                    >
                      {pickedPdf ? 'Upload to Drive' : 'Pick & Upload'}
                    </Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </View>

          {(!vendor.documents || vendor.documents.length === 0) ? (
            <Text style={styles.noDocsText}>
              No Partner Agreement uploaded yet.
            </Text>
          ) : (
            vendor.documents.map(doc => {
              const isVerified = doc.status === 'Verified';
              const isCorrection = doc.status === 'Correction Needed';
              const docFileUrl = doc.driveUrl || doc.fileUrl || vendor.agreement_url;
              return (
                <View key={doc.id} style={styles.docVerifyCard}>
                  <View style={styles.docVerifyTop}>
                    <View style={{ flex: 1 }}>
                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 6,
                          flexWrap: 'wrap',
                        }}
                      >
                        <Text style={styles.docVerifyTitle}>{doc.title}</Text>
                        {docFileUrl && (
                          <View
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              gap: 3,
                              backgroundColor: '#EFF6FF',
                              borderWidth: 1,
                              borderColor: '#BFDBFE',
                              paddingHorizontal: 7,
                              paddingVertical: 2,
                              borderRadius: 999,
                            }}
                          >
                            <Ionicons
                              name="cloud-done"
                              size={11}
                              color={Colors.brandBlue}
                            />
                            <Text
                              style={{
                                fontSize: 10,
                                fontWeight: '700',
                                color: Colors.brandBlue,
                              }}
                            >
                              Google Drive
                            </Text>
                          </View>
                        )}
                      </View>
                      <Text style={styles.docVerifyMeta}>
                        Reg/ID: {doc.docNumber} • File: {doc.fileName}
                        {doc.fileSize ? ` (${formatFileSize(doc.fileSize)})` : ''}
                      </Text>
                      {docFileUrl && (
                        <Text
                          style={{
                            fontSize: 11,
                            color: Colors.brandBlue,
                            marginTop: 2,
                          }}
                          numberOfLines={1}
                        >
                          URL: {docFileUrl}
                        </Text>
                      )}
                      {doc.remarks && (
                        <Text style={styles.docRemarks}>
                          Remark: {doc.remarks}
                        </Text>
                      )}
                    </View>

                    <View
                      style={[
                        styles.docStatusBadge,
                        isVerified && styles.docStatusVerified,
                        isCorrection && styles.docStatusCorrection,
                      ]}
                    >
                      <Text
                        style={[
                          styles.docStatusText,
                          isVerified && styles.docStatusTextVerified,
                          isCorrection && styles.docStatusTextCorrection,
                        ]}
                      >
                        {doc.status}
                      </Text>
                    </View>
                  </View>

                  {(docFileUrl || doc.driveFolderUrl) && (
                    <View
                      style={{
                        flexDirection: 'row',
                        flexWrap: 'wrap',
                        gap: 8,
                        marginTop: 8,
                      }}
                    >
                      {docFileUrl && (
                        <TouchableOpacity
                          onPress={() => Linking.openURL(docFileUrl)}
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 5,
                            backgroundColor: Colors.brandBlueLight,
                            paddingHorizontal: 10,
                            paddingVertical: 6,
                            borderRadius: 8,
                          }}
                        >
                          <Ionicons
                            name="open-outline"
                            size={14}
                            color={Colors.brandBlue}
                          />
                          <Text
                            style={{
                              fontSize: 11,
                              fontWeight: '700',
                              color: Colors.brandBlue,
                            }}
                          >
                            View PDF in Google Drive
                          </Text>
                        </TouchableOpacity>
                      )}
                      {doc.driveFolderUrl && (
                        <TouchableOpacity
                          onPress={() => Linking.openURL(doc.driveFolderUrl!)}
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 5,
                            backgroundColor: Colors.surfaceMuted,
                            borderWidth: 1,
                            borderColor: Colors.border,
                            paddingHorizontal: 10,
                            paddingVertical: 6,
                            borderRadius: 8,
                          }}
                        >
                          <Ionicons
                            name="folder-open-outline"
                            size={14}
                            color={Colors.navyDeep}
                          />
                          <Text
                            style={{
                              fontSize: 11,
                              fontWeight: '700',
                              color: Colors.navyDeep,
                            }}
                          >
                            Open Drive Folder
                          </Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  )}

                  <View style={styles.docActionRow}>
                    <TouchableOpacity
                      style={[
                        styles.verifyDocBtn,
                        isVerified && styles.verifyDocBtnActive,
                      ]}
                      onPress={() =>
                        handleDocStatusChange(doc.id, 'Verified')
                      }
                    >
                      <Ionicons
                        name="checkmark-circle"
                        size={15}
                        color={isVerified ? '#FFFFFF' : Colors.emeraldDark}
                      />
                      <Text
                        style={[
                          styles.verifyDocBtnText,
                          isVerified && { color: '#FFFFFF' },
                        ]}
                      >
                        Mark Verified
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[
                        styles.correctionDocBtn,
                        isCorrection && styles.correctionDocBtnActive,
                      ]}
                      onPress={() =>
                        handleDocStatusChange(
                          doc.id,
                          'Correction Needed',
                          'Document requires clearer copy or updated renewal.'
                        )
                      }
                    >
                      <Ionicons
                        name="alert-circle-outline"
                        size={15}
                        color={isCorrection ? '#FFFFFF' : '#C2410C'}
                      />
                      <Text
                        style={[
                          styles.correctionDocBtnText,
                          isCorrection && { color: '#FFFFFF' },
                        ]}
                      >
                        Correction Needed
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              );
            })
          )}
        </View>

        {/* STAGE 1: BUSINESS DETAILS REVIEW & EDIT */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <MaterialCommunityIcons
              name="domain"
              size={20}
              color={Colors.navyDeep}
            />
            <Text style={styles.cardTitle}>
              Stage 1: Business Details & KYC
            </Text>
          </View>

          <Text style={styles.fieldLabel}>PARTNER / COMPANY TRADE NAME</Text>
          <TextInput
            style={styles.input}
            value={tradeName}
            onChangeText={setTradeName}
          />

          <Text style={styles.fieldLabel}>OWNER / MANAGING DIRECTOR NAME</Text>
          <TextInput
            style={styles.input}
            value={ownerName}
            onChangeText={setOwnerName}
          />

          <Text style={styles.fieldLabel}>LEGAL ENTITY NAME (PAN / GST)</Text>
          <TextInput
            style={styles.input}
            value={legalName}
            onChangeText={setLegalName}
          />

          <Text style={styles.fieldLabel}>LOGIN MOBILE NUMBER</Text>
          <TextInput
            style={styles.input}
            value={mobile}
            onChangeText={t => setMobile(t.replace(/\D/g, ''))}
            keyboardType="phone-pad"
            maxLength={10}
          />

          <Text style={styles.fieldLabel}>REGISTERED BUSINESS ADDRESS</Text>
          <TextInput
            style={[styles.input, { minHeight: 54 }]}
            value={vendor.registered_address || 'Coimbatore, Tamil Nadu'}
            editable={false}
            multiline
          />

          <Text style={styles.fieldLabel}>OPERATING LOCATIONS</Text>
          <View style={styles.chipsRow}>
            {(vendor.operating_locations || ['Coimbatore']).map(loc => (
              <View key={loc} style={styles.locBadge}>
                <Ionicons name="location" size={13} color={Colors.brandBlue} />
                <Text style={styles.locBadgeText}>{loc}</Text>
              </View>
            ))}
          </View>

          <Text style={[styles.fieldLabel, { marginTop: 10 }]}>
            ASSIGNED PARTNER TIER
          </Text>
          <View style={styles.chipsRow}>
            {['Bronze Vendor', 'Silver Vendor', 'Gold Vendor'].map(t => (
              <TouchableOpacity
                key={t}
                style={[styles.tierChip, tier === t && styles.tierChipActive]}
                onPress={() => setTier(t)}
              >
                <Text
                  style={[
                    styles.tierChipText,
                    tier === t && styles.tierChipTextActive,
                  ]}
                >
                  {t}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <View style={styles.twoColRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.fieldLabel}>DEPOSIT TARGET (₹)</Text>
              <TextInput
                style={styles.input}
                value={depositReq}
                onChangeText={setDepositReq}
                keyboardType="numeric"
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.fieldLabel}>DEPOSIT PAID (₹)</Text>
              <TextInput
                style={styles.input}
                value={depositPaid}
                onChangeText={setDepositPaid}
                keyboardType="numeric"
              />
            </View>
          </View>

          <TouchableOpacity
            style={styles.saveProfileBtn}
            onPress={handleSaveProfile}
          >
            <Ionicons name="save-outline" size={18} color="#FFFFFF" />
            <Text style={styles.saveProfileText}>
              Save Business Details Changes
            </Text>
          </TouchableOpacity>
        </View>

        {/* SERVICE CAPABILITY & FLEET CARD */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <MaterialCommunityIcons
              name="truck-outline"
              size={20}
              color={Colors.brandBlue}
            />
            <Text style={styles.cardTitle}>
              Fleet Capacity & Service Readiness
            </Text>
          </View>

          <View style={styles.capabilityRow}>
            <Text style={styles.capLabel}>Vehicles in Fleet:</Text>
            <Text style={styles.capVal}>
              {(vendor.vehicle_types || ['Tata Ace / 1 Ton']).join(', ')}
            </Text>
          </View>

          <View style={styles.capabilityRow}>
            <Text style={styles.capLabel}>Crew Capacity:</Text>
            <Text style={styles.capVal}>
              {vendor.crew_capacity || 4} Trained Packers & Movers
            </Text>
          </View>

          <View style={styles.capabilityRow}>
            <Text style={styles.capLabel}>Service Categories:</Text>
            <Text style={styles.capVal}>
              {(vendor.service_types || ['Home Relocation']).join(', ')}
            </Text>
          </View>
        </View>

        {/* RELATED ORDERS */}
        <View style={styles.card}>
          <View style={styles.cardHeaderBetween}>
            <Text style={styles.cardTitle}>
              Related Orders ({partnerOrders.length})
            </Text>
            <TouchableOpacity
              onPress={() => router.push('/orders/create')}
              style={styles.smallLinkBtn}
            >
              <Text style={styles.smallLinkText}>+ Assign Order</Text>
            </TouchableOpacity>
          </View>

          {partnerOrders.length === 0 ? (
            <Text style={styles.noDocsText}>
              No orders assigned to this partner yet.
            </Text>
          ) : (
            partnerOrders.slice(0, 4).map(o => (
              <TouchableOpacity
                key={o.booking_id}
                style={styles.relatedItemRow}
                onPress={() => router.push(`/orders/${o.booking_id}`)}
              >
                <View>
                  <Text style={styles.relatedItemTitle}>
                    {o.booking_id} • {o.package_name}
                  </Text>
                  <Text style={styles.relatedItemSub}>{o.trip_datetime}</Text>
                </View>
                <Text style={styles.relatedItemVal}>₹{o.vendor_payout}</Text>
              </TouchableOpacity>
            ))
          )}
        </View>

        {/* RELATED WALLET TRANSACTIONS */}
        <View style={styles.card}>
          <View style={styles.cardHeaderBetween}>
            <Text style={styles.cardTitle}>
              Related Ledger ({partnerTxns.length})
            </Text>
            <TouchableOpacity
              onPress={() => router.push('/wallet/create-transaction')}
              style={styles.smallLinkBtn}
            >
              <Text style={styles.smallLinkText}>+ Post Txn</Text>
            </TouchableOpacity>
          </View>

          {partnerTxns.length === 0 ? (
            <Text style={styles.noDocsText}>
              No wallet transactions recorded yet.
            </Text>
          ) : (
            partnerTxns.slice(0, 4).map(t => (
              <View key={t.txn_id} style={styles.relatedItemRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.relatedItemTitle}>
                    {t.reason_code} ({t.txn_id})
                  </Text>
                  <Text style={styles.relatedItemSub}>{t.created_at}</Text>
                </View>
                <Text
                  style={[
                    styles.relatedItemVal,
                    {
                      color:
                        t.type === 'Debited'
                          ? Colors.roseDark
                          : Colors.emeraldDark,
                    },
                  ]}
                >
                  {t.type === 'Debited' ? '-' : '+'}₹{Math.abs(t.amount)}
                </Text>
              </View>
            ))
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Colors.offWhite,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 48,
  },
  toastBanner: {
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: 10,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  toastText: {
    color: Colors.emeraldDark,
    fontSize: 13,
    fontWeight: '700',
    flex: 1,
  },
  heroBanner: {
    backgroundColor: Colors.navyDeep,
    borderRadius: 14,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginBottom: 14,
    ...Shadows.card,
  },
  heroTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#FFFFFF',
    marginBottom: 2,
  },
  heroSub: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.78)',
    marginBottom: 8,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
  },
  statusBadgeText: {
    fontSize: 11,
    fontWeight: '800',
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 14,
    ...Shadows.subtle,
  },
  cardSectionLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.textMuted,
    letterSpacing: 0.5,
    marginBottom: 10,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  cardHeaderBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.navyDeep,
  },
  lifecycleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  lifecycleItem: {
    alignItems: 'center',
    flex: 1,
  },
  lifecycleCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: Colors.offWhite,
    borderWidth: 1.5,
    borderColor: Colors.border,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 4,
  },
  lifecycleCircleDone: {
    backgroundColor: Colors.emerald,
    borderColor: Colors.emerald,
  },
  lifecycleCircleCurrent: {
    backgroundColor: '#EFF6FF',
    borderColor: Colors.brandBlue,
    transform: [{ scale: 1.08 }],
  },
  lifecycleNum: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.textMuted,
  },
  lifecycleNumCurrent: {
    color: Colors.brandBlue,
    fontWeight: '800',
  },
  lifecycleText: {
    fontSize: 9,
    color: Colors.textMuted,
    textAlign: 'center',
    fontWeight: '600',
  },
  lifecycleTextDone: {
    color: Colors.navyDeep,
    fontWeight: '700',
  },
  lifecycleTextCurrent: {
    color: Colors.brandBlue,
    fontWeight: '800',
  },
  approvedNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#ECFDF5',
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  approvedTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.emeraldDark,
  },
  approvedSub: {
    fontSize: 12,
    color: '#065F46',
    marginTop: 2,
    lineHeight: 16,
  },
  decisionExplainer: {
    fontSize: 12,
    color: Colors.textMuted,
    lineHeight: 16,
    marginBottom: 12,
  },
  decisionBtnRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  approveBtn: {
    backgroundColor: Colors.emeraldDark,
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
    minWidth: 160,
    justifyContent: 'center',
  },
  approveBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  correctionBtn: {
    backgroundColor: '#FFF7ED',
    borderWidth: 1,
    borderColor: '#FED7AA',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  correctionBtnText: {
    color: '#C2410C',
    fontSize: 12,
    fontWeight: '700',
  },
  rejectBtn: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  rejectBtnText: {
    color: Colors.roseDark,
    fontSize: 12,
    fontWeight: '700',
  },
  actionFormBox: {
    backgroundColor: Colors.offWhite,
    borderRadius: 8,
    padding: 12,
    marginTop: 12,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  actionFormLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: Colors.navyDeep,
    marginBottom: 6,
  },
  sendCorrectionBtn: {
    backgroundColor: '#C2410C',
    borderRadius: 8,
    paddingVertical: 9,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
  },
  sendCorrectionBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  sendRejectBtn: {
    backgroundColor: Colors.roseDark,
    borderRadius: 8,
    paddingVertical: 9,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
  },
  sendRejectBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  remarksBox: {
    backgroundColor: '#FFF7ED',
    borderRadius: 8,
    padding: 10,
    marginTop: 10,
    borderLeftWidth: 3,
    borderLeftColor: '#C2410C',
  },
  remarksTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: '#C2410C',
    marginBottom: 2,
  },
  remarksText: {
    fontSize: 12,
    color: Colors.navyDeep,
  },
  toggleLockBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
  },
  toggleLockActive: {
    backgroundColor: '#ECFDF5',
    borderColor: '#A7F3D0',
  },
  toggleLockInactive: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
  },
  toggleLockText: {
    fontSize: 11,
    fontWeight: '800',
  },
  activationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.offWhite,
    borderRadius: 10,
    padding: 12,
    marginBottom: 10,
  },
  activationCol: {
    flex: 1,
  },
  activationKey: {
    fontSize: 10,
    fontWeight: '800',
    color: Colors.textMuted,
    marginBottom: 2,
  },
  activationVal: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.navyDeep,
  },
  activationValHighlight: {
    fontSize: 16,
    fontWeight: '900',
    color: Colors.brandBlue,
    letterSpacing: 2,
  },
  otpRotateBtn: {
    backgroundColor: Colors.navyDeep,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  otpRotateText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  orderEligibilityBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#EFF6FF',
    borderRadius: 8,
    padding: 10,
  },
  eligibilityText: {
    fontSize: 11,
    color: Colors.brandBlue,
    fontWeight: '600',
    flex: 1,
  },
  docCheckSub: {
    fontSize: 12,
    color: Colors.textMuted,
    marginBottom: 10,
  },
  noDocsText: {
    fontSize: 12,
    color: Colors.textMuted,
    fontStyle: 'italic',
    paddingVertical: 8,
  },
  docVerifyCard: {
    backgroundColor: Colors.offWhite,
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 10,
  },
  docVerifyTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
    marginBottom: 10,
  },
  docVerifyTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.navyDeep,
  },
  docVerifyMeta: {
    fontSize: 11,
    color: Colors.textMuted,
    marginTop: 2,
  },
  docRemarks: {
    fontSize: 11,
    color: '#C2410C',
    marginTop: 4,
    fontStyle: 'italic',
  },
  docStatusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  docStatusVerified: {
    backgroundColor: '#ECFDF5',
    borderColor: '#A7F3D0',
  },
  docStatusCorrection: {
    backgroundColor: '#FFF7ED',
    borderColor: '#FED7AA',
  },
  docStatusText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#B45309',
  },
  docStatusTextVerified: {
    color: Colors.emeraldDark,
  },
  docStatusTextCorrection: {
    color: '#C2410C',
  },
  docActionRow: {
    flexDirection: 'row',
    gap: 8,
  },
  verifyDocBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: 6,
    paddingVertical: 7,
  },
  verifyDocBtnActive: {
    backgroundColor: Colors.emeraldDark,
    borderColor: Colors.emeraldDark,
  },
  verifyDocBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.emeraldDark,
  },
  correctionDocBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    backgroundColor: '#FFF7ED',
    borderWidth: 1,
    borderColor: '#FED7AA',
    borderRadius: 6,
    paddingVertical: 7,
  },
  correctionDocBtnActive: {
    backgroundColor: '#C2410C',
    borderColor: '#C2410C',
  },
  correctionDocBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#C2410C',
  },
  fieldLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.navyDeep,
    marginBottom: 4,
    letterSpacing: 0.3,
  },
  input: {
    backgroundColor: Colors.offWhite,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 13,
    color: Colors.navyDeep,
    marginBottom: 10,
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 10,
  },
  locBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#EFF6FF',
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  locBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.brandBlue,
  },
  tierChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: Colors.offWhite,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  tierChipActive: {
    backgroundColor: Colors.brandBlue,
    borderColor: Colors.brandBlue,
  },
  tierChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.navyDeep,
  },
  tierChipTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  twoColRow: {
    flexDirection: 'row',
    gap: 10,
  },
  saveProfileBtn: {
    backgroundColor: Colors.navyDeep,
    borderRadius: 8,
    paddingVertical: 11,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
  },
  saveProfileText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  capabilityRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    gap: 8,
  },
  capLabel: {
    fontSize: 12,
    color: Colors.textMuted,
    fontWeight: '600',
  },
  capVal: {
    fontSize: 12,
    color: Colors.navyDeep,
    fontWeight: '700',
    flex: 1,
    textAlign: 'right',
  },
  smallLinkBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  smallLinkText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.brandBlue,
  },
  relatedItemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  relatedItemTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.navyDeep,
  },
  relatedItemSub: {
    fontSize: 11,
    color: Colors.textMuted,
    marginTop: 2,
  },
  relatedItemVal: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.navyDeep,
  },
});
