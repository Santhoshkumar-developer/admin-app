import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Alert,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { AppHeader } from '../../src/components/AppHeader';
import { LoadingDots } from '../../src/components/LoadingDots';
import { CompanyLogo } from '../../src/components/CompanyLogo';
import { useAdminStore } from '../../src/store/adminStore';
import { Colors, Shadows } from '../../src/theme/colors';
import {
  PartnerBusinessType,
  PartnerDocument,
  PartnerDocumentCategory,
} from '../../src/types/models';

const BUSINESS_TYPES: PartnerBusinessType[] = [
  'Sole Proprietorship',
  'Partnership',
  'Private Limited',
  'LLP',
  'Individual',
];

const AVAILABLE_LOCATIONS = [
  'Coimbatore',
  'Tiruppur',
  'Salem',
  'Erode',
  'Madurai',
  'Chennai',
  'Trichy',
  'Namakkal',
  'Karur',
];

const VEHICLE_OPTIONS = [
  'Tata Ace / 1 Ton',
  'Pickup / 1.5 Ton',
  '14ft Eicher / Canter',
  '17ft / 19ft Heavy Truck',
];

const SERVICE_OPTIONS = [
  'Home Relocation',
  'Office Shifting',
  'Vehicle Transport',
  'Intercity Moving',
  'Packing & Unpacking',
];

interface DocFormEntry {
  category: PartnerDocumentCategory;
  title: string;
  docNumber: string;
  fileName: string;
  isAttached: boolean;
}

const DEFAULT_DOC_ENTRIES: DocFormEntry[] = [
  {
    category: 'identity',
    title: 'Aadhaar Card (Front & Back)',
    docNumber: '',
    fileName: 'aadhaar_scan.pdf',
    isAttached: true,
  },
  {
    category: 'identity',
    title: 'Owner PAN Card',
    docNumber: '',
    fileName: 'pan_card.pdf',
    isAttached: true,
  },
  {
    category: 'business',
    title: 'GSTIN Registration Certificate / MSME',
    docNumber: '',
    fileName: 'gst_or_msme_cert.pdf',
    isAttached: true,
  },
  {
    category: 'vehicle',
    title: 'Commercial Vehicle RC Book',
    docNumber: '',
    fileName: 'vehicle_rc_book.pdf',
    isAttached: true,
  },
  {
    category: 'vehicle',
    title: 'Commercial Driving License (Badge)',
    docNumber: '',
    fileName: 'driving_license.pdf',
    isAttached: true,
  },
  {
    category: 'vehicle',
    title: 'Goods Carrier Insurance Policy',
    docNumber: '',
    fileName: 'vehicle_insurance.pdf',
    isAttached: true,
  },
];

/**
 * 5-Stage Partner Onboarding Form
 * Stage 1: Business Details
 * Stage 2: Document Submission
 * Stage 3: Service Capability & Readiness
 * Stage 4: Admin Verification & Approval (Triggered upon submission)
 * Stage 5: Partner Activation (Login Access & Order acceptance)
 */
export default function OnboardPartnerScreen() {
  const router = useRouter();
  const onboardPartner = useAdminStore(state => state.onboardPartner);

  const [currentStep, setCurrentStep] = useState<1 | 2 | 3 | 4>(1);

  // Stage 1: Business Details
  const [tradeName, setTradeName] = useState('');
  const [legalName, setLegalName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [businessType, setBusinessType] =
    useState<PartnerBusinessType>('Sole Proprietorship');
  const [address, setAddress] = useState('');
  const [selectedLocations, setSelectedLocations] = useState<string[]>([
    'Coimbatore',
    'Tiruppur',
  ]);
  const [customCity, setCustomCity] = useState('');
  const [mobile, setMobile] = useState('');

  // Stage 2: Document Submission
  const [docEntries, setDocEntries] =
    useState<DocFormEntry[]>(DEFAULT_DOC_ENTRIES);

  // Stage 3: Service Capability
  const [selectedVehicles, setSelectedVehicles] = useState<string[]>([
    'Tata Ace / 1 Ton',
  ]);
  const [crewCapacity, setCrewCapacity] = useState('4');
  const [selectedServices, setSelectedServices] = useState<string[]>([
    'Home Relocation',
    'Packing & Unpacking',
  ]);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Helper to toggle location
  const toggleLocation = (city: string) => {
    if (selectedLocations.includes(city)) {
      if (selectedLocations.length === 1) return;
      setSelectedLocations(selectedLocations.filter(c => c !== city));
    } else {
      setSelectedLocations([...selectedLocations, city]);
    }
  };

  const addCustomCity = () => {
    const trimmed = customCity.trim();
    if (trimmed && !selectedLocations.includes(trimmed)) {
      setSelectedLocations([...selectedLocations, trimmed]);
      setCustomCity('');
    }
  };

  // Helper to toggle vehicle
  const toggleVehicle = (v: string) => {
    if (selectedVehicles.includes(v)) {
      if (selectedVehicles.length === 1) return;
      setSelectedVehicles(selectedVehicles.filter(item => item !== v));
    } else {
      setSelectedVehicles([...selectedVehicles, v]);
    }
  };

  // Helper to toggle service
  const toggleService = (s: string) => {
    if (selectedServices.includes(s)) {
      if (selectedServices.length === 1) return;
      setSelectedServices(selectedServices.filter(item => item !== s));
    } else {
      setSelectedServices([...selectedServices, s]);
    }
  };

  // Helper to update doc entry
  const updateDocEntry = (
    index: number,
    field: keyof DocFormEntry,
    value: any
  ) => {
    const next = [...docEntries];
    next[index] = { ...next[index], [field]: value };
    setDocEntries(next);
  };

  const handleNextFromStep1 = () => {
    setErrorMsg(null);
    if (!tradeName.trim()) {
      setErrorMsg('Please enter Partner / Company Trade Name.');
      return;
    }
    if (!ownerName.trim()) {
      setErrorMsg('Please enter Owner / Managing Director Name.');
      return;
    }
    if (mobile.replace(/\D/g, '').length !== 10) {
      setErrorMsg('Please enter a valid 10-digit primary mobile number.');
      return;
    }
    if (!address.trim()) {
      setErrorMsg('Please enter the registered business address.');
      return;
    }
    if (selectedLocations.length === 0) {
      setErrorMsg('Please select at least one operating location.');
      return;
    }
    setCurrentStep(2);
  };

  const handleNextFromStep2 = () => {
    setErrorMsg(null);
    const attachedCount = docEntries.filter(d => d.isAttached).length;
    if (attachedCount < 3) {
      setErrorMsg(
        'Please attach at least 3 required identity, business and vehicle documents.'
      );
      return;
    }
    setCurrentStep(3);
  };

  const handleNextFromStep3 = () => {
    setErrorMsg(null);
    if (selectedVehicles.length === 0) {
      setErrorMsg('Please select at least one vehicle in service fleet.');
      return;
    }
    setCurrentStep(4);
  };

  const handleSubmitApplication = async () => {
    setErrorMsg(null);
    setIsSubmitting(true);

    try {
      // Build final PartnerDocument records
      const partnerDocs: PartnerDocument[] = docEntries
        .filter(d => d.isAttached)
        .map((d, i) => ({
          id: `DOC-SUB-${Date.now()}-${i}`,
          category: d.category,
          title: d.title,
          docNumber: d.docNumber.trim() || `REF-${Math.floor(100000 + Math.random() * 900000)}`,
          fileName: d.fileName,
          status: 'Pending',
          uploadedAt: new Date().toISOString(),
        }));

      const newPartner = await onboardPartner({
        name: ownerName.trim(),
        legal_name: legalName.trim() || tradeName.trim(),
        trade_name: tradeName.trim(),
        owner_name: ownerName.trim(),
        business_type: businessType,
        registered_address: address.trim(),
        operating_locations: selectedLocations,
        vehicle_types: selectedVehicles,
        service_types: selectedServices,
        crew_capacity: Number(crewCapacity) || 4,
        documents: partnerDocs,
        mobile: mobile.replace(/\D/g, ''),
        onboarding_status: 'Pending Verification',
        active: false, // Inactive until Admin Approval
        tier: 'Bronze Vendor',
        wallet_balance: 0,
        security_deposit_required: 30000,
        security_deposit_paid: 0,
        support_phone: '+918000123456',
        initial_otp: '4829',
      });

      router.replace(`/partners/${newPartner.vendor_id}`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to submit onboarding application.');
      setIsSubmitting(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <AppHeader
        title="Partner Onboarding"
        subtitle="5-Stage KYC, Verification & Login Access Workflow"
        showBack
      />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        {/* Top Header Card */}
        <View style={styles.heroCard}>
          <CompanyLogo size={52} elevated />
          <View style={{ flex: 1 }}>
            <Text style={styles.heroCardTitle}>
              Fleet Partner Onboarding Portal
            </Text>
            <Text style={styles.heroCardSub}>
              Register verified logistics vendors across Tamil Nadu. Partners
              receive login access once approved by Admin.
            </Text>
          </View>
        </View>

        {/* 5-Stage Stepper Progress Tracker */}
        <View style={styles.stepperContainer}>
          <Text style={styles.stepperHeader}>ONBOARDING WORKFLOW STAGES</Text>
          <View style={styles.stepsRow}>
            {[
              { num: 1, label: 'Business Details' },
              { num: 2, label: 'Doc Submission' },
              { num: 3, label: 'Capabilities' },
              { num: 4, label: 'Review & Submit' },
            ].map(step => {
              const isActive = currentStep === step.num;
              const isPast = currentStep > step.num;
              return (
                <TouchableOpacity
                  key={step.num}
                  style={[
                    styles.stepNode,
                    isActive && styles.stepNodeActive,
                    isPast && styles.stepNodePast,
                  ]}
                  onPress={() => {
                    if (isPast) setCurrentStep(step.num as any);
                  }}
                  disabled={!isPast}
                >
                  <View
                    style={[
                      styles.stepCircle,
                      isActive && styles.stepCircleActive,
                      isPast && styles.stepCirclePast,
                    ]}
                  >
                    {isPast ? (
                      <Ionicons name="checkmark" size={14} color="#FFFFFF" />
                    ) : (
                      <Text
                        style={[
                          styles.stepNum,
                          isActive && styles.stepNumActive,
                        ]}
                      >
                        {step.num}
                      </Text>
                    )}
                  </View>
                  <Text
                    style={[
                      styles.stepLabel,
                      isActive && styles.stepLabelActive,
                      isPast && styles.stepLabelPast,
                    ]}
                    numberOfLines={1}
                  >
                    {step.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
          <View style={styles.nextStagesInfo}>
            <Ionicons name="information-circle" size={14} color={Colors.brandBlue} />
            <Text style={styles.nextStagesText}>
              Subsequent stages: <Text style={{ fontWeight: '700' }}>3. Admin Verification</Text> → <Text style={{ fontWeight: '700' }}>4. Admin Approval</Text> → <Text style={{ fontWeight: '700' }}>5. Partner Activation</Text>
            </Text>
          </View>
        </View>

        {/* Error Notification */}
        {errorMsg && (
          <View style={styles.errorBanner}>
            <Ionicons name="alert-circle" size={18} color={Colors.roseDark} />
            <Text style={styles.errorText}>{errorMsg}</Text>
          </View>
        )}

        {/* ------------------------------------------------------------- */}
        {/* STEP 1: BUSINESS DETAILS */}
        {/* ------------------------------------------------------------- */}
        {currentStep === 1 && (
          <View style={styles.sectionCard}>
            <View style={styles.sectionHeader}>
              <MaterialCommunityIcons
                name="domain"
                size={22}
                color={Colors.brandBlue}
              />
              <View>
                <Text style={styles.sectionTitle}>1. Business Details</Text>
                <Text style={styles.sectionSub}>
                  Collect partner/company name, owner name, business type,
                  address & operating locations.
                </Text>
              </View>
            </View>

            <Text style={styles.label}>COMPANY / PARTNER TRADE NAME *</Text>
            <TextInput
              style={styles.input}
              value={tradeName}
              onChangeText={setTradeName}
              placeholder="e.g. Sri Murugan Logistics & Movers"
              placeholderTextColor={Colors.textMuted}
            />

            <Text style={styles.label}>OWNER / MANAGING DIRECTOR NAME *</Text>
            <TextInput
              style={styles.input}
              value={ownerName}
              onChangeText={setOwnerName}
              placeholder="e.g. Muruganathan Subramanian"
              placeholderTextColor={Colors.textMuted}
            />

            <Text style={styles.label}>LEGAL ENTITY NAME (PAN / GST CERTIFICATE)</Text>
            <TextInput
              style={styles.input}
              value={legalName}
              onChangeText={setLegalName}
              placeholder="e.g. Sri Murugan Logistics LLP"
              placeholderTextColor={Colors.textMuted}
            />

            <Text style={styles.label}>PRIMARY 10-DIGIT MOBILE NUMBER (PARTNER LOGIN) *</Text>
            <View style={styles.mobileRow}>
              <View style={styles.prefixBadge}>
                <Text style={styles.prefixText}>+91</Text>
              </View>
              <TextInput
                style={[styles.input, { flex: 1, marginBottom: 0 }]}
                value={mobile}
                onChangeText={setMobile}
                placeholder="10-digit registered number"
                placeholderTextColor={Colors.textMuted}
                keyboardType="phone-pad"
                maxLength={10}
              />
            </View>
            <Text style={styles.fieldHint}>
              This mobile will be used by the Partner to sign in once activated.
            </Text>

            <Text style={[styles.label, { marginTop: 14 }]}>BUSINESS TYPE *</Text>
            <View style={styles.chipsRow}>
              {BUSINESS_TYPES.map(bt => {
                const isSelected = businessType === bt;
                return (
                  <TouchableOpacity
                    key={bt}
                    style={[styles.chip, isSelected && styles.chipActive]}
                    onPress={() => setBusinessType(bt)}
                  >
                    <Ionicons
                      name={isSelected ? 'radio-button-on' : 'radio-button-off'}
                      size={14}
                      color={isSelected ? '#FFFFFF' : Colors.textMuted}
                    />
                    <Text
                      style={[
                        styles.chipText,
                        isSelected && styles.chipTextActive,
                      ]}
                    >
                      {bt}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={[styles.label, { marginTop: 14 }]}>
              REGISTERED BUSINESS ADDRESS *
            </Text>
            <TextInput
              style={[styles.input, styles.multilineInput]}
              value={address}
              onChangeText={setAddress}
              placeholder="Complete building, street, landmark, city & pincode"
              placeholderTextColor={Colors.textMuted}
              multiline
              numberOfLines={3}
            />

            <Text style={styles.label}>OPERATING LOCATIONS (SELECT ALL THAT APPLY) *</Text>
            <View style={styles.chipsRow}>
              {AVAILABLE_LOCATIONS.map(city => {
                const isSelected = selectedLocations.includes(city);
                return (
                  <TouchableOpacity
                    key={city}
                    style={[
                      styles.locationChip,
                      isSelected && styles.locationChipActive,
                    ]}
                    onPress={() => toggleLocation(city)}
                  >
                    <Ionicons
                      name={isSelected ? 'checkmark-circle' : 'add-circle-outline'}
                      size={15}
                      color={isSelected ? '#FFFFFF' : Colors.navyDeep}
                    />
                    <Text
                      style={[
                        styles.locationChipText,
                        isSelected && styles.locationChipTextActive,
                      ]}
                    >
                      {city}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Custom City input */}
            <View style={styles.customCityRow}>
              <TextInput
                style={[styles.input, { flex: 1, marginBottom: 0 }]}
                value={customCity}
                onChangeText={setCustomCity}
                placeholder="Add other operating city / hub..."
                placeholderTextColor={Colors.textMuted}
              />
              <TouchableOpacity
                style={styles.addCityBtn}
                onPress={addCustomCity}
              >
                <Ionicons name="add" size={18} color="#FFFFFF" />
                <Text style={styles.addCityBtnText}>Add</Text>
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={styles.primaryBtn}
              onPress={handleNextFromStep1}
              activeOpacity={0.88}
            >
              <Text style={styles.primaryBtnText}>
                Continue to Document Submission
              </Text>
              <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
        )}

        {/* ------------------------------------------------------------- */}
        {/* STEP 2: DOCUMENT SUBMISSION */}
        {/* ------------------------------------------------------------- */}
        {currentStep === 2 && (
          <View style={styles.sectionCard}>
            <View style={styles.sectionHeader}>
              <MaterialCommunityIcons
                name="file-document-multiple-outline"
                size={22}
                color={Colors.brandBlue}
              />
              <View>
                <Text style={styles.sectionTitle}>2. Document Submission</Text>
                <Text style={styles.sectionSub}>
                  Upload identity, business and vehicle documents as applicable.
                </Text>
              </View>
            </View>

            {/* Category breakdown */}
            {(['identity', 'business', 'vehicle'] as PartnerDocumentCategory[]).map(
              cat => {
                const catEntries = docEntries
                  .map((entry, idx) => ({ entry, idx }))
                  .filter(item => item.entry.category === cat);

                const catTitle =
                  cat === 'identity'
                    ? 'A. Identity Documents (KYC)'
                    : cat === 'business'
                    ? 'B. Business Registration Documents'
                    : 'C. Commercial Fleet & Vehicle Documents';

                return (
                  <View key={cat} style={styles.docCategoryBlock}>
                    <Text style={styles.docCategoryTitle}>{catTitle}</Text>

                    {catEntries.map(({ entry, idx }) => (
                      <View key={entry.title} style={styles.docItemCard}>
                        <View style={styles.docTopRow}>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.docTitle}>{entry.title}</Text>
                            <Text style={styles.docFileName}>
                              Attached: {entry.fileName}
                            </Text>
                          </View>

                          <TouchableOpacity
                            style={[
                              styles.docToggleBtn,
                              entry.isAttached && styles.docToggleBtnActive,
                            ]}
                            onPress={() =>
                              updateDocEntry(idx, 'isAttached', !entry.isAttached)
                            }
                          >
                            <Ionicons
                              name={
                                entry.isAttached
                                  ? 'checkmark-done-circle'
                                  : 'cloud-upload-outline'
                              }
                              size={16}
                              color={entry.isAttached ? Colors.emeraldDark : Colors.brandBlue}
                            />
                            <Text
                              style={[
                                styles.docToggleText,
                                entry.isAttached && styles.docToggleTextActive,
                              ]}
                            >
                              {entry.isAttached ? 'Attached' : 'Upload'}
                            </Text>
                          </TouchableOpacity>
                        </View>

                        {entry.isAttached && (
                          <View style={styles.docInputWrap}>
                            <Text style={styles.docNumberLabel}>
                              DOCUMENT / REGISTRATION NUMBER:
                            </Text>
                            <TextInput
                              style={styles.docInput}
                              value={entry.docNumber}
                              onChangeText={val =>
                                updateDocEntry(idx, 'docNumber', val)
                              }
                              placeholder={
                                cat === 'vehicle'
                                  ? 'e.g. TN-38-BZ-4109 or Policy No'
                                  : cat === 'business'
                                  ? 'e.g. 33AABCK1234F1Z8'
                                  : 'e.g. Aadhaar / PAN number'
                              }
                              placeholderTextColor={Colors.textMuted}
                            />
                          </View>
                        )}
                      </View>
                    ))}
                  </View>
                );
              }
            )}

            <View style={styles.buttonRow}>
              <TouchableOpacity
                style={styles.backBtn}
                onPress={() => setCurrentStep(1)}
              >
                <Ionicons name="arrow-back" size={18} color={Colors.navyDeep} />
                <Text style={styles.backBtnText}>Back</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.primaryBtn, { flex: 1, marginTop: 0 }]}
                onPress={handleNextFromStep2}
              >
                <Text style={styles.primaryBtnText}>
                  Continue to Capabilities
                </Text>
                <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* ------------------------------------------------------------- */}
        {/* STEP 3: SERVICE CAPABILITY */}
        {/* ------------------------------------------------------------- */}
        {currentStep === 3 && (
          <View style={styles.sectionCard}>
            <View style={styles.sectionHeader}>
              <MaterialCommunityIcons
                name="truck-fast-outline"
                size={22}
                color={Colors.brandBlue}
              />
              <View>
                <Text style={styles.sectionTitle}>
                  3. Service Capability & Fleet
                </Text>
                <Text style={styles.sectionSub}>
                  Admin will verify vehicle capacity, crew readiness and service
                  offerings.
                </Text>
              </View>
            </View>

            <Text style={styles.label}>FLEET VEHICLE TYPES (CHOOSE AT LEAST ONE) *</Text>
            <View style={styles.chipsRow}>
              {VEHICLE_OPTIONS.map(v => {
                const isSelected = selectedVehicles.includes(v);
                return (
                  <TouchableOpacity
                    key={v}
                    style={[styles.chip, isSelected && styles.chipActive]}
                    onPress={() => toggleVehicle(v)}
                  >
                    <Ionicons
                      name={isSelected ? 'checkbox' : 'square-outline'}
                      size={15}
                      color={isSelected ? '#FFFFFF' : Colors.textMuted}
                    />
                    <Text
                      style={[
                        styles.chipText,
                        isSelected && styles.chipTextActive,
                      ]}
                    >
                      {v}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={[styles.label, { marginTop: 14 }]}>
              CREW SIZE / PACKERS CAPACITY *
            </Text>
            <View style={styles.crewRow}>
              {['2', '4', '6', '8', '12+'].map(c => {
                const isSelected = crewCapacity === c;
                return (
                  <TouchableOpacity
                    key={c}
                    style={[
                      styles.crewBtn,
                      isSelected && styles.crewBtnActive,
                    ]}
                    onPress={() => setCrewCapacity(c)}
                  >
                    <Text
                      style={[
                        styles.crewBtnText,
                        isSelected && styles.crewBtnTextActive,
                      ]}
                    >
                      {c} Staff
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={[styles.label, { marginTop: 14 }]}>
              ELIGIBLE SERVICE OFFERINGS
            </Text>
            <View style={styles.chipsRow}>
              {SERVICE_OPTIONS.map(s => {
                const isSelected = selectedServices.includes(s);
                return (
                  <TouchableOpacity
                    key={s}
                    style={[
                      styles.locationChip,
                      isSelected && styles.locationChipActive,
                    ]}
                    onPress={() => toggleService(s)}
                  >
                    <Ionicons
                      name={isSelected ? 'checkmark' : 'add'}
                      size={14}
                      color={isSelected ? '#FFFFFF' : Colors.navyDeep}
                    />
                    <Text
                      style={[
                        styles.locationChipText,
                        isSelected && styles.locationChipTextActive,
                      ]}
                    >
                      {s}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={styles.buttonRow}>
              <TouchableOpacity
                style={styles.backBtn}
                onPress={() => setCurrentStep(2)}
              >
                <Ionicons name="arrow-back" size={18} color={Colors.navyDeep} />
                <Text style={styles.backBtnText}>Back</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.primaryBtn, { flex: 1, marginTop: 0 }]}
                onPress={handleNextFromStep3}
              >
                <Text style={styles.primaryBtnText}>Review & Submit</Text>
                <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* ------------------------------------------------------------- */}
        {/* STEP 4: REVIEW & SUBMIT FOR ADMIN VERIFICATION */}
        {/* ------------------------------------------------------------- */}
        {currentStep === 4 && (
          <View style={styles.sectionCard}>
            <View style={styles.sectionHeader}>
              <MaterialCommunityIcons
                name="shield-check-outline"
                size={22}
                color={Colors.emeraldDark}
              />
              <View>
                <Text style={styles.sectionTitle}>
                  4. Review Onboarding Submission
                </Text>
                <Text style={styles.sectionSub}>
                  Verify all details before submitting for Admin Verification.
                </Text>
              </View>
            </View>

            {/* Summary details */}
            <View style={styles.summaryCard}>
              <Text style={styles.summaryHeader}>1. BUSINESS DETAILS</Text>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryKey}>Company Name:</Text>
                <Text style={styles.summaryVal}>{tradeName}</Text>
              </View>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryKey}>Owner / MD:</Text>
                <Text style={styles.summaryVal}>{ownerName}</Text>
              </View>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryKey}>Business Type:</Text>
                <Text style={styles.summaryVal}>{businessType}</Text>
              </View>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryKey}>Login Mobile:</Text>
                <Text style={styles.summaryVal}>+91 {mobile}</Text>
              </View>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryKey}>Address:</Text>
                <Text style={[styles.summaryVal, { flex: 1 }]}>{address}</Text>
              </View>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryKey}>Hubs:</Text>
                <Text style={styles.summaryVal}>
                  {selectedLocations.join(', ')}
                </Text>
              </View>
            </View>

            <View style={styles.summaryCard}>
              <Text style={styles.summaryHeader}>2. SUBMITTED DOCUMENTS</Text>
              {docEntries
                .filter(d => d.isAttached)
                .map(d => (
                  <View key={d.title} style={styles.summaryDocItem}>
                    <Ionicons
                      name="document-attach"
                      size={15}
                      color={Colors.brandBlue}
                    />
                    <Text style={styles.summaryDocTitle}>{d.title}</Text>
                    <Text style={styles.summaryDocStatus}>Pending Check</Text>
                  </View>
                ))}
            </View>

            <View style={styles.summaryCard}>
              <Text style={styles.summaryHeader}>
                3. SERVICE CAPABILITY & FLEET
              </Text>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryKey}>Vehicles:</Text>
                <Text style={styles.summaryVal}>
                  {selectedVehicles.join(', ')}
                </Text>
              </View>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryKey}>Crew Size:</Text>
                <Text style={styles.summaryVal}>{crewCapacity} Personnel</Text>
              </View>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryKey}>Services:</Text>
                <Text style={styles.summaryVal}>
                  {selectedServices.join(', ')}
                </Text>
              </View>
            </View>

            {/* Lifecycle Stages Explainer Box */}
            <View style={styles.lifecycleNotice}>
              <Ionicons
                name="information-circle"
                size={20}
                color={Colors.brandBlue}
              />
              <View style={{ flex: 1 }}>
                <Text style={styles.noticeTitle}>
                  Lifecycle Workflow Notice
                </Text>
                <Text style={styles.noticeText}>
                  • <Text style={{ fontWeight: '700' }}>Stage 3 (Admin Verification)</Text>: Admin inspects uploaded identity, business and vehicle documents.
                  {'\n'}• <Text style={{ fontWeight: '700' }}>Stage 4 (Admin Approval)</Text>: Admin reviews service capability and Approves, Rejects, or Requests Corrections.
                  {'\n'}• <Text style={{ fontWeight: '700' }}>Stage 5 (Partner Activation)</Text>: Once approved, partner receives instant login access and can begin accepting eligible orders.
                </Text>
              </View>
            </View>

            <View style={styles.buttonRow}>
              <TouchableOpacity
                style={styles.backBtn}
                onPress={() => setCurrentStep(3)}
              >
                <Ionicons name="arrow-back" size={18} color={Colors.navyDeep} />
                <Text style={styles.backBtnText}>Back</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.submitBtn,
                  isSubmitting && styles.submitBtnDisabled,
                ]}
                onPress={handleSubmitApplication}
                disabled={isSubmitting}
                activeOpacity={0.88}
              >
                {isSubmitting ? (
                  <LoadingDots color="#FFFFFF" />
                ) : (
                  <>
                    <Ionicons name="checkmark-done" size={18} color="#FFFFFF" />
                    <Text style={styles.submitBtnText}>
                      Submit for Admin Verification
                    </Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </View>
        )}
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
  heroCard: {
    backgroundColor: Colors.brandBlueLight,
    borderRadius: 20,
    padding: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginBottom: 16,
    borderWidth: 1.5,
    borderColor: Colors.brandBlueSoft,
    ...Shadows.card,
  },
  heroCardTitle: {
    fontSize: 17,
    fontWeight: '900',
    color: Colors.brandBlueDark,
    marginBottom: 4,
  },
  heroCardSub: {
    fontSize: 12,
    color: Colors.textSecondary,
    lineHeight: 17,
  },
  stepperContainer: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    ...Shadows.card,
  },
  stepperHeader: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.textMuted,
    letterSpacing: 0.5,
    marginBottom: 10,
  },
  stepsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  stepNode: {
    alignItems: 'center',
    flex: 1,
  },
  stepNodeActive: {},
  stepNodePast: {},
  stepCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: Colors.offWhite,
    borderWidth: 1.5,
    borderColor: Colors.border,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 4,
  },
  stepCircleActive: {
    borderColor: Colors.brandBlue,
    backgroundColor: '#EFF6FF',
    transform: [{ scale: 1.05 }],
  },
  stepCirclePast: {
    borderColor: Colors.emerald,
    backgroundColor: Colors.emerald,
  },
  stepNum: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textMuted,
  },
  stepNumActive: {
    color: Colors.brandBlue,
    fontWeight: '800',
  },
  stepLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: Colors.textMuted,
    textAlign: 'center',
  },
  stepLabelActive: {
    color: Colors.brandBlue,
    fontWeight: '700',
  },
  stepLabelPast: {
    color: Colors.navyDeep,
  },
  nextStagesInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#F0F9FF',
    borderRadius: 8,
    padding: 8,
    marginTop: 10,
  },
  nextStagesText: {
    fontSize: 11,
    color: Colors.brandBlue,
    flex: 1,
  },
  errorBanner: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 10,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 14,
  },
  errorText: {
    color: Colors.roseDark,
    fontSize: 13,
    fontWeight: '600',
    flex: 1,
  },
  sectionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: Colors.border,
    ...Shadows.card,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderSubtle,
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.navyDeep,
  },
  sectionSub: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 2,
    lineHeight: 17,
  },
  label: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.brandBlueDark,
    marginBottom: 6,
    letterSpacing: 0.5,
  },
  input: {
    backgroundColor: Colors.surface,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: Colors.brandBlueSoft,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    fontWeight: '600',
    color: Colors.textPrimary,
    marginBottom: 12,
  },
  multilineInput: {
    minHeight: 64,
    textAlignVertical: 'top',
  },
  mobileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  prefixBadge: {
    backgroundColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  prefixText: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.navyDeep,
  },
  fieldHint: {
    fontSize: 11,
    color: Colors.textMuted,
    marginBottom: 12,
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.offWhite,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  chipActive: {
    backgroundColor: Colors.brandBlue,
    borderColor: Colors.brandBlue,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.navyDeep,
  },
  chipTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  locationChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#F1F5F9',
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  locationChipActive: {
    backgroundColor: Colors.navyDeep,
    borderColor: Colors.navyDeep,
  },
  locationChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.navyDeep,
  },
  locationChipTextActive: {
    color: '#FFFFFF',
  },
  customCityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 16,
  },
  addCityBtn: {
    backgroundColor: Colors.navyDeep,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  addCityBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  docCategoryBlock: {
    marginBottom: 18,
  },
  docCategoryTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.brandBlue,
    marginBottom: 8,
    letterSpacing: 0.3,
  },
  docItemCard: {
    backgroundColor: Colors.offWhite,
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 10,
  },
  docTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  docTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.navyDeep,
  },
  docFileName: {
    fontSize: 11,
    color: Colors.textMuted,
    marginTop: 2,
  },
  docToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: Colors.brandBlue,
    backgroundColor: '#EFF6FF',
  },
  docToggleBtnActive: {
    borderColor: Colors.emerald,
    backgroundColor: '#ECFDF5',
  },
  docToggleText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.brandBlue,
  },
  docToggleTextActive: {
    color: Colors.emeraldDark,
  },
  docInputWrap: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  docNumberLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: Colors.textMuted,
    marginBottom: 4,
  },
  docInput: {
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 10,
    paddingVertical: 6,
    fontSize: 12,
    color: Colors.navyDeep,
  },
  crewRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  crewBtn: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.offWhite,
  },
  crewBtnActive: {
    backgroundColor: Colors.navyDeep,
    borderColor: Colors.navyDeep,
  },
  crewBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.navyDeep,
  },
  crewBtnTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  buttonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 16,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  backBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.navyDeep,
  },
  primaryBtn: {
    backgroundColor: Colors.brandBlue,
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 16,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
    ...Shadows.subtle,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  submitBtn: {
    flex: 1,
    backgroundColor: Colors.emeraldDark,
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 16,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    ...Shadows.subtle,
  },
  submitBtnDisabled: {
    opacity: 0.6,
  },
  submitBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  summaryCard: {
    backgroundColor: Colors.offWhite,
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 12,
  },
  summaryHeader: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.navyDeep,
    marginBottom: 8,
    letterSpacing: 0.4,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
    gap: 8,
  },
  summaryKey: {
    fontSize: 12,
    color: Colors.textMuted,
    fontWeight: '600',
  },
  summaryVal: {
    fontSize: 12,
    color: Colors.navyDeep,
    fontWeight: '700',
  },
  summaryDocItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  summaryDocTitle: {
    fontSize: 12,
    color: Colors.navyDeep,
    flex: 1,
  },
  summaryDocStatus: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.amberGold,
  },
  lifecycleNotice: {
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: 10,
    padding: 12,
    flexDirection: 'row',
    gap: 10,
    marginBottom: 14,
  },
  noticeTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.brandBlue,
    marginBottom: 4,
  },
  noticeText: {
    fontSize: 11,
    color: '#1E3A8A',
    lineHeight: 16,
  },
});
