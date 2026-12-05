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
  StatusBar as RNStatusBar,
} from 'react-native';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { LoadingDots } from '../../src/components/LoadingDots';
import { CoverageSelector } from '../../src/components/CoverageSelector';
import { CityPickerModal } from '../../src/components/CityPickerModal';
import { useAdminStore } from '../../src/store/adminStore';
import { Colors, Shadows } from '../../src/theme/colors';
import {
  CityStateMaster,
  PartnerBusinessType,
  VendorServiceCoverage,
} from '../../src/types/models';
import {
  summarizeCoverage,
  validateServiceCoverage,
} from '../../src/utils/pdfUpload';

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

const STEP_META = [
  { num: 1, short: 'Basics', title: 'Basic Vendor Details' },
  { num: 2, short: 'Coverage', title: 'City Coverage' },
  { num: 3, short: 'Review', title: 'Review & Login Access' },
] as const;

export default function OnboardPartnerScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const topInset = Math.max(
    insets.top,
    Platform.OS === 'android' ? RNStatusBar.currentHeight || 32 : 44
  );

  const onboardPartner = useAdminStore(state => state.onboardPartner);
  const vehicles = useAdminStore(state => state.vehicles);
  const vendors = useAdminStore(state => state.vendors);
  const canManagePartners = useAdminStore(state => state.canManagePartners);

  const [currentStep, setCurrentStep] = useState<1 | 2 | 3>(1);

  // Step 1: Basic Vendor Details & Fleet
  const [tradeName, setTradeName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [legalName, setLegalName] = useState('');
  const [mobile, setMobile] = useState('');
  const [alternateMobile, setAlternateMobile] = useState('');
  const [email, setEmail] = useState('');
  const [gstNumber, setGstNumber] = useState('');
  const [businessType, setBusinessType] =
    useState<PartnerBusinessType>('Sole Proprietorship');
  const [address, setAddress] = useState('');
  const [baseCity, setBaseCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [cityPickerVisible, setCityPickerVisible] = useState(false);
  const [coverageCustomized, setCoverageCustomized] = useState(false);
  const [pincode, setPincode] = useState('');
  const [selectedVehicles, setSelectedVehicles] = useState<string[]>([
    'Tata Ace / 1 Ton',
  ]);
  const [crewCapacity, setCrewCapacity] = useState<number>(4);
  const [selectedServices, setSelectedServices] = useState<string[]>([
    'Home Relocation',
    'Packing & Unpacking',
  ]);

  // Step 2: City Coverage
  const [coverage, setCoverage] = useState<VendorServiceCoverage>({
    intra_city_enabled: true,
    intra_city_cities: ['Coimbatore'],
    inter_city_enabled: false,
    inter_city_pickup_cities: [],
    inter_city_delivery_cities: [],
    inter_city_pan_india_delivery: false,
  });

  // Step 3: Initial Vendor App Login Access Mode
  const [enableLoginImmediately, setEnableLoginImmediately] = useState(false);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [step1Errors, setStep1Errors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const clearStep1Error = (field: string) => {
    setStep1Errors(prev => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const availableVehicleNames =
    vehicles.filter(v => v.active && !v.is_deleted).length > 0
      ? vehicles.filter(v => v.active && !v.is_deleted).map(v => v.name)
      : DEFAULT_VEHICLE_OPTIONS;

  const toggleVehicle = (vehicleName: string) => {
    setSelectedVehicles(prev => {
      if (prev.includes(vehicleName)) {
        if (prev.length === 1) return prev;
        return prev.filter(v => v !== vehicleName);
      }
      return [...prev, vehicleName];
    });
  };

  const toggleService = (serviceName: string) => {
    setSelectedServices(prev => {
      if (prev.includes(serviceName)) {
        if (prev.length === 1) return prev;
        return prev.filter(s => s !== serviceName);
      }
      return [...prev, serviceName];
    });
  };

  const validateStep1 = (): boolean => {
    setErrorMsg(null);
    const nextErrors: Record<string, string> = {};

    if (!tradeName.trim()) {
      nextErrors.tradeName = 'Please enter Partner / Company Trade Name.';
    }
    if (!ownerName.trim()) {
      nextErrors.ownerName = 'Please enter Owner / Contact Person Name.';
    }

    const cleanMobile = mobile.replace(/\D/g, '');
    if (cleanMobile.length !== 10) {
      nextErrors.mobile = 'Please enter a valid 10-digit primary mobile number.';
    } else {
      const duplicate = vendors.find(
        v => v.mobile.replace(/\D/g, '') === cleanMobile
      );
      if (duplicate) {
        nextErrors.mobile = `Mobile +91 ${cleanMobile} is already registered to ${duplicate.trade_name || duplicate.name} (${duplicate.vendor_id}).`;
      }
    }

    if (!address.trim()) {
      nextErrors.address = 'Please enter the registered business address.';
    }
    if (!baseCity.trim()) {
      nextErrors.baseCity = 'Please select a Base City from the City-State Master.';
    }

    const cleanPincode = pincode.replace(/\D/g, '');
    if (cleanPincode.length > 0 && cleanPincode.length !== 6) {
      nextErrors.pincode = 'Pincode must be 6 digits.';
    }

    const cleanGst = gstNumber.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
    if (cleanGst.length > 0 && cleanGst.length !== 15) {
      nextErrors.gstNumber = 'GSTIN must be 15 alphanumeric characters.';
    }

    const cleanAlt = alternateMobile.replace(/\D/g, '');
    if (cleanAlt.length > 0 && cleanAlt.length !== 10) {
      nextErrors.alternateMobile = 'Alternate phone must be 10 digits.';
    }

    const trimmedEmail = email.trim();
    if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      nextErrors.email = 'Please enter a valid email address.';
    }

    if (selectedVehicles.length === 0) {
      nextErrors.selectedVehicles = 'Please select at least one vehicle in the partner fleet.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setStep1Errors(nextErrors);
      return false;
    }

    setStep1Errors({});
    return true;
  };

  const handleSelectBaseCity = (item: CityStateMaster) => {
    setBaseCity(item.city);
    setStateName(item.state);
    clearStep1Error('baseCity');
    if (!coverageCustomized) {
      setCoverage(prev => ({
        ...prev,
        intra_city_cities: [item.city],
      }));
    }
  };

  const validateStep2 = (): boolean => {
    setErrorMsg(null);
    const check = validateServiceCoverage(coverage);
    if (!check.valid) {
      setErrorMsg(check.error || 'Please configure service coverage.');
      return false;
    }
    return true;
  };

  const handleNext = () => {
    if (currentStep === 1) {
      if (!validateStep1()) return;
      setCurrentStep(2);
    } else if (currentStep === 2) {
      if (!validateStep2()) return;
      setCurrentStep(3);
    }
  };

  const handleBack = () => {
    setErrorMsg(null);
    if (currentStep > 1) {
      setCurrentStep((currentStep - 1) as 1 | 2 | 3);
    } else if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)/partners');
    }
  };

  const handleSubmitApplication = async () => {
    if (isSubmitting) return;
    setErrorMsg(null);
    setIsSubmitting(true);

    try {
      const newPartner = await onboardPartner({
        name: ownerName.trim(),
        legal_name: legalName.trim() || tradeName.trim(),
        trade_name: tradeName.trim(),
        owner_name: ownerName.trim(),
        email: email.trim() || undefined,
        alternate_mobile: alternateMobile.replace(/\D/g, '') || undefined,
        gst_number: gstNumber.trim().toUpperCase() || undefined,
        business_type: businessType,
        registered_address: address.trim(),
        base_city: baseCity.trim() || undefined,
        state: stateName.trim() || undefined,
        pincode: pincode.trim() || undefined,
        service_coverage: coverage,
        vehicle_types: selectedVehicles,
        service_types: selectedServices,
        crew_capacity: Number(crewCapacity) || 4,
        documents: [],
        agreement_status: 'Not Uploaded',
        mobile: mobile.replace(/\D/g, ''),
        enable_login_immediately: enableLoginImmediately,
        onboarding_status: enableLoginImmediately
          ? 'Approved'
          : 'Pending Verification',
        active: enableLoginImmediately,
        tier: 'Bronze Vendor',
        security_deposit_required: 30000,
        security_deposit_paid: 0,
        support_phone: '+918000123456',
      });

      router.replace(`/partners/${newPartner.vendor_id}`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to submit onboarding application.');
      setIsSubmitting(false);
    }
  };

  const coverageSummary = summarizeCoverage(coverage);
  const currentStepInfo = STEP_META[currentStep - 1];

  return (
    <KeyboardAvoidingView style={styles.screen} behavior="padding">
      <StatusBar style="light" />

      {/* TOP NAVY HEADER (Reference UI Top Bar Layout with Existing Colors) */}
      <View style={[styles.topHero, { paddingTop: topInset + 10 }]}>
        <View style={styles.topNavRow}>
          <TouchableOpacity
            style={styles.headerBackBtn}
            onPress={handleBack}
            activeOpacity={0.8}
          >
            <Ionicons name="arrow-back" size={20} color={Colors.white} />
          </TouchableOpacity>

          <Text style={styles.headerCenterTitle}>Onboard Partner</Text>

          <View style={styles.headerAccentPill}>
            <Text style={styles.headerAccentPillText}>
              Step {currentStep}/3
            </Text>
            <View style={styles.headerAccentDot}>
              <MaterialCommunityIcons
                name="truck-fast"
                size={12}
                color={Colors.navyDeep}
              />
            </View>
          </View>
        </View>

        <Text style={styles.heroSubtitleText}>
          Packers & Movers Partner Registration • {currentStepInfo.title}
        </Text>
      </View>

      {/* ROUNDED WHITE SHEET OVERLAPPING HEADER */}
      <View style={styles.sheetOuter}>
        {/* Overlapping Circular Step Progress Ring (Reference UI 00:40 Badge Pattern) */}
        <View style={styles.floatingRingWrap}>
          <View style={styles.floatingRingOuter}>
            <View style={styles.floatingRingInner}>
              <Text style={styles.floatingRingValue}>{currentStep}/3</Text>
              <Text style={styles.floatingRingLabel}>
                {currentStepInfo.short}
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.sheetHandle} />

        {/* Interactive Step Pills */}
        <View style={styles.stepPillBar}>
          {STEP_META.map(step => {
            const isActive = currentStep === step.num;
            const isDone = currentStep > step.num;
            return (
              <TouchableOpacity
                key={step.num}
                style={[
                  styles.stepPill,
                  isActive && styles.stepPillActive,
                  isDone && styles.stepPillDone,
                ]}
                onPress={() => {
                  if (isDone) {
                    setErrorMsg(null);
                    setCurrentStep(step.num);
                  }
                }}
                disabled={!isDone}
              >
                {isDone ? (
                  <Ionicons
                    name="checkmark-circle"
                    size={13}
                    color={Colors.emeraldDark}
                  />
                ) : (
                  <Text
                    style={[
                      styles.stepPillNum,
                      isActive && styles.stepPillNumActive,
                    ]}
                  >
                    {step.num}
                  </Text>
                )}
                <Text
                  style={[
                    styles.stepPillText,
                    isActive && styles.stepPillTextActive,
                    isDone && styles.stepPillTextDone,
                  ]}
                  numberOfLines={1}
                >
                  {step.short}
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
          {errorMsg && (
            <View style={styles.errorBanner}>
              <Ionicons
                name="alert-circle"
                size={18}
                color={Colors.roseDark}
              />
              <Text style={styles.errorText}>{errorMsg}</Text>
            </View>
          )}

          {/* =============================================================== */}
          {/* STEP 1: BASIC VENDOR DETAILS                                    */}
          {/* =============================================================== */}
          {currentStep === 1 && (
            <View style={styles.sectionStack}>
              <View style={styles.cleanCard}>
                <Text style={styles.cardAccentTitle}>
                  01 • Business & Contact Info
                </Text>

                <Text style={styles.label}>COMPANY / TRADE NAME *</Text>
                <TextInput
                  style={[
                    styles.input,
                    step1Errors.tradeName && styles.inputError,
                  ]}
                  value={tradeName}
                  onChangeText={t => {
                    setTradeName(t);
                    clearStep1Error('tradeName');
                  }}
                  placeholder="e.g. Sri Murugan Packers & Movers"
                  placeholderTextColor={Colors.textMuted}
                />
                {step1Errors.tradeName && (
                  <Text style={styles.fieldErrorText}>
                    {step1Errors.tradeName}
                  </Text>
                )}

                <Text style={styles.label}>OWNER / CONTACT PERSON NAME *</Text>
                <TextInput
                  style={[
                    styles.input,
                    step1Errors.ownerName && styles.inputError,
                  ]}
                  value={ownerName}
                  onChangeText={t => {
                    setOwnerName(t);
                    clearStep1Error('ownerName');
                  }}
                  placeholder="e.g. Muruganathan Subramanian"
                  placeholderTextColor={Colors.textMuted}
                />
                {step1Errors.ownerName && (
                  <Text style={styles.fieldErrorText}>
                    {step1Errors.ownerName}
                  </Text>
                )}

                <Text style={styles.label}>
                  PRIMARY MOBILE (VENDOR APP LOGIN) *
                </Text>
                <View style={styles.mobileRow}>
                  <View style={styles.prefixBadge}>
                    <Text style={styles.prefixText}>+91</Text>
                  </View>
                  <TextInput
                    style={[
                      styles.input,
                      { flex: 1, marginBottom: 0 },
                      step1Errors.mobile && styles.inputError,
                    ]}
                    value={mobile}
                    onChangeText={t => {
                      setMobile(t.replace(/\D/g, '').slice(0, 10));
                      clearStep1Error('mobile');
                    }}
                    placeholder="10-digit mobile number"
                    placeholderTextColor={Colors.textMuted}
                    keyboardType="number-pad"
                    maxLength={10}
                  />
                </View>
                {step1Errors.mobile && (
                  <Text style={[styles.fieldErrorText, { marginTop: 4 }]}>
                    {step1Errors.mobile}
                  </Text>
                )}
                <Text style={styles.fieldHint}>
                  Used by the vendor to sign in to the Partner App via 4-digit OTP.
                </Text>

                <Text style={styles.label}>BUSINESS TYPE *</Text>
                <View style={styles.chipsRow}>
                  {BUSINESS_TYPES.map(bt => {
                    const active = businessType === bt;
                    return (
                      <TouchableOpacity
                        key={bt}
                        style={[
                          styles.pillChip,
                          active && styles.pillChipActive,
                        ]}
                        onPress={() => setBusinessType(bt)}
                      >
                        <Text
                          style={[
                            styles.pillChipText,
                            active && styles.pillChipTextActive,
                          ]}
                        >
                          {bt}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <View style={styles.dashedDivider} />

                <Text style={styles.label}>REGISTERED BUSINESS ADDRESS *</Text>
                <TextInput
                  style={[
                    styles.input,
                    styles.multilineInput,
                    step1Errors.address && styles.inputError,
                  ]}
                  value={address}
                  onChangeText={t => {
                    setAddress(t);
                    clearStep1Error('address');
                  }}
                  placeholder="Building, street, landmark, locality..."
                  placeholderTextColor={Colors.textMuted}
                  multiline
                  numberOfLines={3}
                />
                {step1Errors.address && (
                  <Text style={styles.fieldErrorText}>
                    {step1Errors.address}
                  </Text>
                )}

                <View style={styles.twoColRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.label}>BASE CITY *</Text>
                    <TouchableOpacity
                      style={[
                        styles.input,
                        styles.citySelectTrigger,
                        step1Errors.baseCity && styles.inputError,
                      ]}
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
                    {step1Errors.baseCity && (
                      <Text style={styles.fieldErrorText}>
                        {step1Errors.baseCity}
                      </Text>
                    )}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.label}>PINCODE</Text>
                    <TextInput
                      style={[
                        styles.input,
                        step1Errors.pincode && styles.inputError,
                      ]}
                      value={pincode}
                      onChangeText={t => {
                        setPincode(t.replace(/\D/g, '').slice(0, 6));
                        clearStep1Error('pincode');
                      }}
                      placeholder="641012"
                      placeholderTextColor={Colors.textMuted}
                      keyboardType="number-pad"
                      maxLength={6}
                    />
                    {step1Errors.pincode && (
                      <Text style={styles.fieldErrorText}>
                        {step1Errors.pincode}
                      </Text>
                    )}
                  </View>
                </View>

                <View style={styles.twoColRow}>
                  <View style={{ flex: 1 }}>
                    <View style={styles.stateLabelRow}>
                      <Text style={[styles.label, { marginBottom: 0 }]}>
                        STATE
                      </Text>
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
                      placeholder="Auto-fills from city"
                      placeholderTextColor={Colors.textMuted}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.label}>GSTIN (OPTIONAL)</Text>
                    <TextInput
                      style={[
                        styles.input,
                        step1Errors.gstNumber && styles.inputError,
                      ]}
                      value={gstNumber}
                      onChangeText={t => {
                        setGstNumber(
                          t
                            .replace(/[^a-zA-Z0-9]/g, '')
                            .toUpperCase()
                            .slice(0, 15)
                        );
                        clearStep1Error('gstNumber');
                      }}
                      placeholder="33AABCK1234F1Z8"
                      placeholderTextColor={Colors.textMuted}
                      autoCapitalize="characters"
                      maxLength={15}
                    />
                    {step1Errors.gstNumber && (
                      <Text style={styles.fieldErrorText}>
                        {step1Errors.gstNumber}
                      </Text>
                    )}
                  </View>
                </View>

                <View style={styles.twoColRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.label}>LEGAL NAME (OPTIONAL)</Text>
                    <TextInput
                      style={styles.input}
                      value={legalName}
                      onChangeText={setLegalName}
                      placeholder="PAN / GST entity name"
                      placeholderTextColor={Colors.textMuted}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.label}>ALT. PHONE (OPTIONAL)</Text>
                    <TextInput
                      style={[
                        styles.input,
                        step1Errors.alternateMobile && styles.inputError,
                      ]}
                      value={alternateMobile}
                      onChangeText={t => {
                        setAlternateMobile(t.replace(/\D/g, '').slice(0, 10));
                        clearStep1Error('alternateMobile');
                      }}
                      placeholder="10-digit backup"
                      placeholderTextColor={Colors.textMuted}
                      keyboardType="number-pad"
                      maxLength={10}
                    />
                    {step1Errors.alternateMobile && (
                      <Text style={styles.fieldErrorText}>
                        {step1Errors.alternateMobile}
                      </Text>
                    )}
                  </View>
                </View>

                <Text style={styles.label}>EMAIL ADDRESS (OPTIONAL)</Text>
                <TextInput
                  style={[styles.input, step1Errors.email && styles.inputError]}
                  value={email}
                  onChangeText={t => {
                    setEmail(t);
                    clearStep1Error('email');
                  }}
                  placeholder="partner@company.in"
                  placeholderTextColor={Colors.textMuted}
                  keyboardType="email-address"
                  autoCapitalize="none"
                />
                {step1Errors.email && (
                  <Text style={styles.fieldErrorText}>{step1Errors.email}</Text>
                )}
              </View>

              {/* Fleet & Crew Basics Card */}
              <View style={styles.cleanCard}>
                <Text style={styles.cardAccentTitle}>
                  02 • Fleet & Crew Readiness
                </Text>

                <Text style={styles.label}>
                  FLEET VEHICLES (SELECT ALL AVAILABLE) *
                </Text>
                <View style={styles.chipsRow}>
                  {availableVehicleNames.map(vName => {
                    const active = selectedVehicles.includes(vName);
                    return (
                      <TouchableOpacity
                        key={vName}
                        style={[
                          styles.pillChip,
                          active && styles.pillChipActive,
                        ]}
                        onPress={() => toggleVehicle(vName)}
                      >
                        <Ionicons
                          name={active ? 'checkmark-circle' : 'add-circle-outline'}
                          size={14}
                          color={active ? Colors.white : Colors.textSecondary}
                        />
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
                {step1Errors.selectedVehicles && (
                  <Text style={[styles.fieldErrorText, { marginTop: 6 }]}>
                    {step1Errors.selectedVehicles}
                  </Text>
                )}

                <View style={styles.crewStepperRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.crewStepperTitle}>
                      Trained Packers Crew Size
                    </Text>
                    <Text style={styles.crewStepperSub}>
                      {crewCapacity} staff personnel available
                    </Text>
                  </View>
                  <View style={styles.qtyStepper}>
                    <TouchableOpacity
                      style={styles.qtyBtn}
                      onPress={() =>
                        setCrewCapacity(prev => Math.max(1, prev - 1))
                      }
                    >
                      <Ionicons
                        name="remove"
                        size={16}
                        color={Colors.navyDeep}
                      />
                    </TouchableOpacity>
                    <Text style={styles.qtyText}>{crewCapacity}</Text>
                    <TouchableOpacity
                      style={styles.qtyBtn}
                      onPress={() => setCrewCapacity(prev => prev + 1)}
                    >
                      <Ionicons name="add" size={16} color={Colors.navyDeep} />
                    </TouchableOpacity>
                  </View>
                </View>

                <Text style={styles.label}>PACKERS & MOVERS SERVICES</Text>
                <View style={styles.chipsRow}>
                  {SERVICE_OPTIONS.map(s => {
                    const active = selectedServices.includes(s);
                    return (
                      <TouchableOpacity
                        key={s}
                        style={[
                          styles.pillChip,
                          active && styles.pillChipActive,
                        ]}
                        onPress={() => toggleService(s)}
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
              </View>
            </View>
          )}

          {/* =============================================================== */}
          {/* STEP 2: INTER-CITY & INTRA-CITY COVERAGE                        */}
          {/* =============================================================== */}
          {currentStep === 2 && (
            <View style={styles.sectionStack}>
              <View style={styles.infoBanner}>
                <View style={styles.infoIconCircle}>
                  <MaterialCommunityIcons
                    name="map-marker-distance"
                    size={18}
                    color={Colors.brandBlue}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.infoBannerTitle}>
                    City Coverage
                  </Text>
                  <Text style={styles.infoBannerSub}>
                    Select the service cities for this partner from the
                    City-State Master.
                  </Text>
                </View>
              </View>

              <CoverageSelector
                value={coverage}
                onChange={next => {
                  setCoverageCustomized(true);
                  setCoverage(next);
                }}
              />
            </View>
          )}

          {/* =============================================================== */}
          {/* STEP 3: REVIEW, LOGIN ACCESS OPTION & SUBMIT                    */}
          {/* =============================================================== */}
          {currentStep === 3 && (
            <View style={styles.sectionStack}>
              {/* Summary Card 1: Basic Info */}
              <View style={styles.reviewCard}>
                <View style={styles.reviewCardTop}>
                  <Text style={styles.cardAccentTitle}>
                    01 • Basic Vendor Details
                  </Text>
                  <TouchableOpacity onPress={() => setCurrentStep(1)}>
                    <Text style={styles.editLinkText}>Edit</Text>
                  </TouchableOpacity>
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
                        name="domain"
                        size={15}
                        color={Colors.brandBlue}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.dualColLabel}>Company</Text>
                      <Text style={styles.dualColVal}>{tradeName}</Text>
                      <Text style={styles.dualColSub}>
                        {ownerName} • {businessType}
                      </Text>
                      {baseCity ? (
                        <Text style={styles.dualColSub}>
                          {baseCity}
                          {stateName ? `, ${stateName}` : ''}
                        </Text>
                      ) : null}
                    </View>
                  </View>

                  <View style={styles.dualColItem}>
                    <View
                      style={[
                        styles.miniCircle,
                        { backgroundColor: Colors.emeraldLight },
                      ]}
                    >
                      <Ionicons
                        name="call"
                        size={14}
                        color={Colors.emeraldDark}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.dualColLabel}>App Login Mobile</Text>
                      <Text style={styles.dualColVal}>+91 {mobile}</Text>
                      <Text style={styles.dualColSub}>
                        {selectedVehicles.length} vehicle(s) • {crewCapacity} crew
                      </Text>
                    </View>
                  </View>
                </View>
              </View>

              {/* Summary Card 2: City Coverage */}
              <View style={styles.reviewCard}>
                <View style={styles.reviewCardTop}>
                  <Text style={styles.cardAccentTitle}>
                    02 • City Coverage
                  </Text>
                  <TouchableOpacity onPress={() => setCurrentStep(2)}>
                    <Text style={styles.editLinkText}>Edit</Text>
                  </TouchableOpacity>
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
                        name="home-city"
                        size={15}
                        color={Colors.brandBlue}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.dualColLabel}>City Coverage</Text>
                      <Text style={styles.dualColVal}>
                        {coverage.intra_city_enabled ? 'Enabled' : 'Disabled'}
                      </Text>
                      <Text style={styles.dualColSub}>
                        {coverageSummary.intraText}
                      </Text>
                    </View>
                  </View>
                </View>
              </View>

              {/* Vendor App Login Access Option */}
              <View style={styles.cleanCard}>
                <Text style={styles.cardAccentTitle}>
                  03 • Initial Vendor App Login Access
                </Text>

                <TouchableOpacity
                  style={[
                    styles.accessOptionCard,
                    !enableLoginImmediately && styles.accessOptionCardSelected,
                  ]}
                  onPress={() => setEnableLoginImmediately(false)}
                  activeOpacity={0.85}
                >
                  <Ionicons
                    name={
                      !enableLoginImmediately
                        ? 'radio-button-on'
                        : 'radio-button-off'
                    }
                    size={20}
                    color={
                      !enableLoginImmediately
                        ? Colors.brandBlue
                        : Colors.textMuted
                    }
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.accessOptionTitle}>
                      Submit for Verification (Login Locked)
                    </Text>
                    <Text style={styles.accessOptionSub}>
                      Recommended. Partner stays pending until Admin verifies
                      details & enables Vendor App access.
                    </Text>
                  </View>
                </TouchableOpacity>

                {canManagePartners() && (
                  <TouchableOpacity
                    style={[
                      styles.accessOptionCard,
                      enableLoginImmediately && styles.accessOptionCardSelected,
                    ]}
                    onPress={() => setEnableLoginImmediately(true)}
                    activeOpacity={0.85}
                  >
                    <Ionicons
                      name={
                        enableLoginImmediately
                          ? 'radio-button-on'
                          : 'radio-button-off'
                      }
                      size={20}
                      color={
                        enableLoginImmediately
                          ? Colors.brandBlue
                          : Colors.textMuted
                      }
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.accessOptionTitle}>
                        Approve & Enable Vendor App Login Now
                      </Text>
                      <Text style={styles.accessOptionSub}>
                        Activates partner immediately on +91 {mobile} so they
                        can sign in and receive orders right away.
                      </Text>
                    </View>
                  </TouchableOpacity>
                )}
              </View>
            </View>
          )}
        </ScrollView>

        {/* STICKY BOTTOM FULL-PILL DUAL CTA BAR (Reference UI Decline/Accept Pill Pattern) */}
        <View
          style={[
            styles.bottomActionBar,
            { paddingBottom: Math.max(insets.bottom, 14) },
          ]}
        >
          <TouchableOpacity
            style={styles.secondaryPillBtn}
            onPress={handleBack}
            disabled={isSubmitting}
            activeOpacity={0.85}
          >
            <Text style={styles.secondaryPillText}>
              {currentStep === 1 ? 'Cancel' : 'Back'}
            </Text>
          </TouchableOpacity>

          {currentStep < 3 ? (
            <TouchableOpacity
              style={styles.primaryPillBtn}
              onPress={handleNext}
              activeOpacity={0.88}
            >
              <Text style={styles.primaryPillText}>Continue</Text>
              <Ionicons name="arrow-forward" size={16} color={Colors.white} />
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              style={[
                styles.primaryPillBtn,
                enableLoginImmediately && { backgroundColor: Colors.emeraldDark },
                isSubmitting && { opacity: 0.7 },
              ]}
              onPress={handleSubmitApplication}
              disabled={isSubmitting}
              activeOpacity={0.88}
            >
              {isSubmitting ? (
                <View style={styles.submittingInline}>
                  <LoadingDots color={Colors.white} size={5} />
                  <Text style={styles.primaryPillText} numberOfLines={1}>
                    Saving...
                  </Text>
                </View>
              ) : (
                <>
                  <Ionicons
                    name="checkmark-done"
                    size={17}
                    color={Colors.white}
                  />
                  <Text style={styles.primaryPillText}>
                    {enableLoginImmediately
                      ? 'Onboard & Activate'
                      : 'Submit Partner'}
                  </Text>
                </>
              )}
            </TouchableOpacity>
          )}
        </View>
      </View>

      <CityPickerModal
        visible={cityPickerVisible}
        selectedCity={baseCity}
        title="Select Partner Base City"
        onSelect={handleSelectBaseCity}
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
    marginBottom: 10,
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
    letterSpacing: -0.2,
  },
  headerAccentPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.amberGold,
    paddingLeft: 10,
    paddingRight: 4,
    paddingVertical: 4,
    borderRadius: 999,
  },
  headerAccentPillText: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.navyDeep,
  },
  headerAccentDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: Colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroSubtitleText: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.78)',
    textAlign: 'center',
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
    borderColor: Colors.brandBlue,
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
  stepPillBar: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    gap: 6,
    marginBottom: 10,
  },
  stepPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 7,
    paddingHorizontal: 6,
    borderRadius: 999,
    backgroundColor: Colors.surfaceMuted,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  stepPillActive: {
    backgroundColor: Colors.navyDeep,
    borderColor: Colors.navyDeep,
  },
  stepPillDone: {
    backgroundColor: Colors.emeraldLight,
    borderColor: Colors.emerald,
  },
  stepPillNum: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.textMuted,
  },
  stepPillNumActive: {
    color: Colors.amberGold,
  },
  stepPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  stepPillTextActive: {
    color: Colors.white,
  },
  stepPillTextDone: {
    color: Colors.emeraldDark,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 28,
  },
  sectionStack: {
    gap: 14,
  },
  errorBanner: {
    backgroundColor: Colors.roseLight,
    borderWidth: 1,
    borderColor: Colors.rose,
    borderRadius: 12,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  errorText: {
    color: Colors.roseDark,
    fontSize: 12,
    fontWeight: '700',
    flex: 1,
  },
  cleanCard: {
    backgroundColor: Colors.surface,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    ...Shadows.subtle,
  },
  cardAccentTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.brandOrange,
    marginBottom: 12,
    letterSpacing: 0.2,
  },
  cardHelperText: {
    fontSize: 12,
    color: Colors.textSecondary,
    lineHeight: 18,
    marginBottom: 14,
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
    paddingHorizontal: 13,
    paddingVertical: 11,
    fontSize: 14,
    fontWeight: '600',
    color: Colors.textPrimary,
    marginBottom: 12,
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
  multilineInput: {
    minHeight: 68,
    textAlignVertical: 'top',
  },
  mobileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  prefixBadge: {
    backgroundColor: Colors.surfaceMuted,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  prefixText: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.navyDeep,
  },
  fieldHint: {
    fontSize: 11,
    color: Colors.textMuted,
    marginBottom: 12,
  },
  twoColRow: {
    flexDirection: 'row',
    gap: 10,
  },
  dashedDivider: {
    borderBottomWidth: 1,
    borderStyle: 'dashed',
    borderBottomColor: Colors.border,
    marginVertical: 12,
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  pillChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: Colors.surfaceMuted,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  pillChipActive: {
    backgroundColor: Colors.navyDeep,
    borderColor: Colors.navyDeep,
  },
  pillChipText: {
    fontSize: 12,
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
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 14,
  },
  crewStepperTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  crewStepperSub: {
    fontSize: 11,
    color: Colors.textSecondary,
    marginTop: 2,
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
  infoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: Colors.brandBlueLight,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: Colors.brandBlueSoft,
  },
  infoIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoBannerTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.navyDeep,
  },
  infoBannerSub: {
    fontSize: 11,
    color: Colors.textSecondary,
    marginTop: 2,
    lineHeight: 16,
  },
  reviewCard: {
    backgroundColor: Colors.surface,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: Colors.border,
    ...Shadows.subtle,
  },
  reviewCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  editLinkText: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.brandBlue,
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
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  dualColLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.textMuted,
  },
  dualColVal: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.textPrimary,
    marginTop: 1,
  },
  dualColSub: {
    fontSize: 11,
    color: Colors.textSecondary,
    marginTop: 2,
    lineHeight: 15,
  },
  accessOptionCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: Colors.surfaceMuted,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 10,
  },
  accessOptionCardSelected: {
    backgroundColor: Colors.brandBlueLight,
    borderColor: Colors.brandBlue,
    borderWidth: 1.5,
  },
  accessOptionTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  accessOptionSub: {
    fontSize: 11,
    color: Colors.textSecondary,
    marginTop: 2,
    lineHeight: 16,
  },
  bottomActionBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 12,
    backgroundColor: Colors.surface,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  secondaryPillBtn: {
    flex: 1,
    height: 50,
    borderRadius: 999,
    backgroundColor: Colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  secondaryPillText: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  primaryPillBtn: {
    flex: 1.4,
    height: 50,
    borderRadius: 999,
    backgroundColor: Colors.brandBlue,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 16,
    ...Shadows.subtle,
  },
  primaryPillText: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.white,
  },
  submittingInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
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
});
