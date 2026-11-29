import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Dimensions,
  ActivityIndicator,
  Platform,
  StatusBar as RNStatusBar,
  NativeSyntheticEvent,
  NativeScrollEvent,
} from 'react-native';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useAdminStore } from '../src/store/adminStore';
import { CompanyLogo } from '../src/components/CompanyLogo';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

const PRIMARY_BLUE = '#0F4C97';
const SOFT_BLUE = '#EBF3FF';
const MID_BLUE = '#3B82F6';
const SLATE_BG = '#F1F5F9';
const SLATE_LINE = '#CBD5E1';
const TEXT_DARK = '#0F172A';
const TEXT_MUTED = '#64748B';

interface OnboardingSlide {
  id: string;
  title: string;
  description: string;
}

const SLIDES: OnboardingSlide[] = [
  {
    id: 'dispatch',
    title: 'Smart Order Dispatch',
    description:
      'Create, schedule, and assign household or corporate shifting orders to verified partners in real time.',
  },
  {
    id: 'partners',
    title: 'Partner KYC & Fleet',
    description:
      'Onboard moving partners with 5-stage KYC verification, fleet capacity tracking, and instant access control.',
  },
  {
    id: 'notifications',
    title: 'Wallet & Notifications',
    description:
      'With timely notifications and live wallet ledger sync, you will never miss a booking update or settlement.',
  },
  {
    id: 'operations',
    title: 'Manage Your Operations',
    description:
      'Control customers, inventory CFT volumes, and vehicle rate masters seamlessly from one unified admin portal.',
  },
];

function SlideIllustration({ slideId }: { slideId: string }) {
  if (slideId === 'dispatch') {
    return (
      <View style={styles.illusCanvas}>
        {/* Soft background decorative frame */}
        <View style={styles.bgFrameWide} />
        <View style={styles.bgFrameSmall} />

        {/* Central Dispatch Card */}
        <View style={styles.dispatchCard}>
          <View style={styles.dispatchTopBar}>
            <View style={styles.blueDot} />
            <View style={styles.barLong} />
          </View>
          <View style={styles.dispatchIconCircle}>
            <MaterialCommunityIcons
              name="truck-fast-outline"
              size={54}
              color={PRIMARY_BLUE}
            />
          </View>
          <View style={styles.dispatchLineGroup}>
            <View style={styles.barMedium} />
            <View style={styles.barShort} />
          </View>
        </View>

        {/* Floating Accent Badges */}
        <View style={[styles.floatBadge, { top: 26, right: 26 }]}>
          <Ionicons name="time-outline" size={20} color={PRIMARY_BLUE} />
        </View>
        <View
          style={[
            styles.floatPill,
            { bottom: 26, left: 22, backgroundColor: PRIMARY_BLUE },
          ]}
        >
          <Ionicons name="checkmark-circle" size={14} color="#FFFFFF" />
          <Text style={styles.floatPillText}>Scheduled</Text>
        </View>
        <View style={[styles.plantDot, { bottom: 28, right: 32 }]}>
          <MaterialCommunityIcons
            name="package-variant-closed"
            size={22}
            color="#EF4444"
          />
        </View>
      </View>
    );
  }

  if (slideId === 'partners') {
    return (
      <View style={styles.illusCanvas}>
        {/* Top Stars & Ribbon like reference slide 2 */}
        <View style={styles.starsRow}>
          <Ionicons name="star" size={18} color={PRIMARY_BLUE} />
          <Ionicons
            name="star"
            size={24}
            color={PRIMARY_BLUE}
            style={{ marginBottom: 6 }}
          />
          <Ionicons name="star" size={18} color={PRIMARY_BLUE} />
        </View>
        <View style={styles.ribbonBadge}>
          <Text style={styles.ribbonText}>VERIFIED</Text>
        </View>

        {/* Central Partner Verification Card */}
        <View style={styles.partnerCard}>
          <View style={styles.partnerAvatar}>
            <MaterialCommunityIcons
              name="shield-account"
              size={44}
              color="#FFFFFF"
            />
          </View>
          <View style={styles.partnerLines}>
            <View style={[styles.barLong, { width: 92 }]} />
            <View style={[styles.barShort, { width: 64 }]} />
          </View>
        </View>

        {/* Floating Checkmark */}
        <View style={[styles.floatBadge, { top: 82, right: 26 }]}>
          <Ionicons name="checkmark-done" size={20} color="#10B981" />
        </View>
        <View style={[styles.floatBadge, { bottom: 28, left: 28 }]}>
          <MaterialCommunityIcons
            name="file-document-check-outline"
            size={20}
            color={PRIMARY_BLUE}
          />
        </View>
      </View>
    );
  }

  if (slideId === 'notifications') {
    return (
      <View style={styles.illusCanvas}>
        {/* Phone Frame like reference slide 3 */}
        <View style={styles.phoneMockup}>
          <View style={styles.phoneNotch} />
          <Text style={styles.phoneTime}>09:20</Text>
          <View style={styles.phoneNotifCard}>
            <View style={styles.notifBellBadge}>
              <Ionicons name="notifications" size={14} color="#FFFFFF" />
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              <View style={[styles.barMedium, { width: '85%' }]} />
              <View style={[styles.barShort, { width: '55%' }]} />
            </View>
          </View>
          <View style={styles.phoneSubRow}>
            <View style={[styles.barShort, { width: '70%' }]} />
            <View style={[styles.barShort, { width: '45%' }]} />
          </View>
        </View>

        {/* Left Alert Bubble */}
        <View style={[styles.alertBubble, { top: 48, left: 26 }]}>
          <Ionicons name="alert" size={20} color={PRIMARY_BLUE} />
        </View>
        {/* Right Wallet Badge */}
        <View style={[styles.floatBadge, { bottom: 30, right: 26 }]}>
          <Ionicons name="wallet-outline" size={20} color={PRIMARY_BLUE} />
        </View>
      </View>
    );
  }

  // Slide 4: Manage Your Operations
  return (
    <View style={styles.illusCanvas}>
      {/* Back Card */}
      <View style={styles.opsBackCard}>
        <View style={[styles.barShort, { width: 52, backgroundColor: '#FCA5A5' }]} />
        <View style={[styles.barMedium, { width: 76, marginTop: 6 }]} />
      </View>

      {/* Main Portal Card */}
      <View style={styles.opsMainCard}>
        <CompanyLogo size={50} />
        <Text style={styles.opsBrandLabel}>PackerSolutions</Text>
        <View style={styles.opsStatsRow}>
          <View style={styles.opsStatChip}>
            <MaterialCommunityIcons
              name="account-group-outline"
              size={14}
              color={PRIMARY_BLUE}
            />
            <Text style={styles.opsStatText}>Masters</Text>
          </View>
          <View style={styles.opsStatChip}>
            <MaterialCommunityIcons
              name="clipboard-list-outline"
              size={14}
              color={PRIMARY_BLUE}
            />
            <Text style={styles.opsStatText}>Orders</Text>
          </View>
        </View>
        <View style={styles.opsMiniBtn}>
          <Text style={styles.opsMiniBtnText}>ADMIN PORTAL</Text>
        </View>
      </View>

      <View style={[styles.floatBadge, { top: 34, left: 24 }]}>
        <MaterialCommunityIcons
          name="database-cog-outline"
          size={20}
          color={PRIMARY_BLUE}
        />
      </View>
    </View>
  );
}

/**
 * Screen 0.1 - Initial Splash & 4-Slide Onboarding Walkthrough
 * Validates existing Admin Session; routes directly to /(tabs)/orders if signed in,
 * otherwise presents the 4-slide onboarding carousel leading to /login.
 */
export default function SplashScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const topInset = Math.max(
    insets.top,
    Platform.OS === 'android' ? RNStatusBar.currentHeight || 28 : 44
  );
  const bottomInset = Math.max(insets.bottom, 20);

  const initializeAndValidateSession = useAdminStore(
    state => state.initializeAndValidateSession
  );

  const [checkingSession, setCheckingSession] = useState(true);
  const [activeIndex, setActiveIndex] = useState(0);
  const flatListRef = useRef<FlatList<OnboardingSlide>>(null);

  useEffect(() => {
    let isMounted = true;
    const boot = async () => {
      const hasValidSession = await initializeAndValidateSession();
      if (!isMounted) return;
      if (hasValidSession) {
        router.replace('/(tabs)/orders');
      } else {
        setCheckingSession(false);
      }
    };
    boot();
    return () => {
      isMounted = false;
    };
  }, [initializeAndValidateSession, router]);

  const handleScrollEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const offsetX = e.nativeEvent.contentOffset.x;
    const index = Math.round(offsetX / SCREEN_WIDTH);
    if (index >= 0 && index < SLIDES.length) {
      setActiveIndex(index);
    }
  };

  const goToSlide = (index: number) => {
    flatListRef.current?.scrollToIndex({ index, animated: true });
    setActiveIndex(index);
  };

  const handleNext = () => {
    if (activeIndex < SLIDES.length - 1) {
      goToSlide(activeIndex + 1);
    } else {
      router.replace('/login');
    }
  };

  const handleBack = () => {
    if (activeIndex > 0) {
      goToSlide(activeIndex - 1);
    }
  };

  const handleSkip = () => {
    router.replace('/login');
  };

  if (checkingSession) {
    return (
      <View style={styles.loadingScreen}>
        <StatusBar style="dark" />
        <CompanyLogo size={88} elevated />
        <ActivityIndicator
          size="small"
          color={PRIMARY_BLUE}
          style={{ marginTop: 22 }}
        />
      </View>
    );
  }

  const isLastSlide = activeIndex === SLIDES.length - 1;

  return (
    <View style={styles.screen}>
      <StatusBar style="dark" />

      {/* Top Navigation Row (Back Arrow on slides 2-4) */}
      <View style={[styles.topBar, { paddingTop: topInset + 8 }]}>
        {activeIndex > 0 ? (
          <TouchableOpacity
            style={styles.backBtn}
            onPress={handleBack}
            activeOpacity={0.7}
            accessibilityLabel="Previous slide"
          >
            <Ionicons name="arrow-back" size={22} color={TEXT_DARK} />
          </TouchableOpacity>
        ) : (
          <View style={styles.backBtnPlaceholder} />
        )}
      </View>

      {/* Swipeable 4-Slide Onboarding Carousel */}
      <FlatList
        ref={flatListRef}
        data={SLIDES}
        keyExtractor={item => item.id}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        bounces={false}
        onMomentumScrollEnd={handleScrollEnd}
        renderItem={({ item }) => (
          <View style={styles.slidePage}>
            <View style={styles.illustrationSection}>
              <SlideIllustration slideId={item.id} />
            </View>

            <View style={styles.copySection}>
              <Text style={styles.slideTitle}>{item.title}</Text>
              <Text style={styles.slideDesc}>{item.description}</Text>
            </View>
          </View>
        )}
      />

      {/* Centered 4-Dash Progress Indicator */}
      <View style={styles.indicatorRow}>
        {SLIDES.map((slide, idx) => {
          const isActive = idx === activeIndex;
          return (
            <TouchableOpacity
              key={slide.id}
              onPress={() => goToSlide(idx)}
              activeOpacity={0.8}
              style={styles.indicatorHitArea}
            >
              <View
                style={[
                  styles.indicatorDash,
                  isActive && styles.indicatorDashActive,
                ]}
              />
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Bottom Action Footer */}
      <View style={[styles.footerBar, { paddingBottom: bottomInset + 14 }]}>
        {isLastSlide ? (
          <TouchableOpacity
            style={styles.getStartedBtn}
            onPress={handleNext}
            activeOpacity={0.85}
          >
            <Text style={styles.getStartedText}>Get Started</Text>
          </TouchableOpacity>
        ) : (
          <View style={styles.splitFooter}>
            <TouchableOpacity
              style={styles.skipBtn}
              onPress={handleSkip}
              activeOpacity={0.7}
            >
              <Text style={styles.skipText}>Skip</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.nextArrowBtn}
              onPress={handleNext}
              activeOpacity={0.85}
              accessibilityLabel="Next slide"
            >
              <Ionicons name="arrow-forward" size={22} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  loadingScreen: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  screen: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  topBar: {
    paddingHorizontal: 20,
    paddingBottom: 6,
    flexDirection: 'row',
    alignItems: 'center',
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backBtnPlaceholder: {
    width: 40,
    height: 40,
  },
  slidePage: {
    width: SCREEN_WIDTH,
    flex: 1,
    justifyContent: 'space-between',
    paddingHorizontal: 28,
    paddingBottom: 12,
  },
  illustrationSection: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
  },
  illusCanvas: {
    width: Math.min(SCREEN_WIDTH - 56, 300),
    height: 260,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  bgFrameWide: {
    position: 'absolute',
    top: 24,
    left: 16,
    width: 120,
    height: 82,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
  },
  bgFrameSmall: {
    position: 'absolute',
    bottom: 36,
    right: 18,
    width: 96,
    height: 70,
    borderRadius: 12,
    backgroundColor: SOFT_BLUE,
  },
  dispatchCard: {
    width: 176,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 18,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.08,
    shadowRadius: 18,
    elevation: 5,
  },
  dispatchTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    alignSelf: 'stretch',
    marginBottom: 14,
  },
  blueDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: PRIMARY_BLUE,
  },
  dispatchIconCircle: {
    width: 92,
    height: 92,
    borderRadius: 46,
    backgroundColor: SOFT_BLUE,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  dispatchLineGroup: {
    alignSelf: 'stretch',
    gap: 6,
    alignItems: 'center',
  },
  barLong: {
    height: 7,
    borderRadius: 4,
    backgroundColor: SLATE_LINE,
    flex: 1,
  },
  barMedium: {
    height: 7,
    width: '78%',
    borderRadius: 4,
    backgroundColor: '#CBD5E1',
  },
  barShort: {
    height: 6,
    width: '50%',
    borderRadius: 4,
    backgroundColor: '#E2E8F0',
  },
  floatBadge: {
    position: 'absolute',
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 4,
  },
  floatPill: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    shadowColor: PRIMARY_BLUE,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.2,
    shadowRadius: 10,
    elevation: 4,
  },
  floatPillText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  plantDot: {
    position: 'absolute',
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FEF2F2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  starsRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 6,
    marginBottom: 6,
  },
  ribbonBadge: {
    backgroundColor: '#334155',
    paddingHorizontal: 18,
    paddingVertical: 5,
    borderRadius: 6,
    marginBottom: 14,
  },
  ribbonText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  partnerCard: {
    width: 170,
    backgroundColor: SLATE_BG,
    borderRadius: 20,
    padding: 18,
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  partnerAvatar: {
    width: 78,
    height: 78,
    borderRadius: 39,
    backgroundColor: PRIMARY_BLUE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  partnerLines: {
    alignItems: 'center',
    gap: 6,
  },
  phoneMockup: {
    width: 146,
    height: 220,
    borderRadius: 22,
    backgroundColor: '#FFFFFF',
    borderWidth: 2.5,
    borderColor: '#334155',
    paddingHorizontal: 12,
    paddingTop: 10,
    alignItems: 'center',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.09,
    shadowRadius: 16,
    elevation: 5,
  },
  phoneNotch: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#CBD5E1',
    marginBottom: 12,
  },
  phoneTime: {
    fontSize: 22,
    fontWeight: '800',
    color: '#334155',
    letterSpacing: 0.5,
    marginBottom: 16,
  },
  phoneNotifCard: {
    width: '115%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 4,
    marginBottom: 14,
  },
  notifBellBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#EF4444',
    alignItems: 'center',
    justifyContent: 'center',
  },
  phoneSubRow: {
    width: '100%',
    gap: 7,
    paddingHorizontal: 4,
  },
  alertBubble: {
    position: 'absolute',
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: SOFT_BLUE,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  opsBackCard: {
    position: 'absolute',
    top: 24,
    right: 28,
    width: 112,
    height: 80,
    borderRadius: 14,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 12,
  },
  opsMainCard: {
    width: 184,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 18,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.09,
    shadowRadius: 18,
    elevation: 5,
    marginTop: 14,
  },
  opsBrandLabel: {
    fontSize: 14,
    fontWeight: '800',
    color: TEXT_DARK,
    marginTop: 10,
    marginBottom: 10,
  },
  opsStatsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  opsStatChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: SOFT_BLUE,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
  },
  opsStatText: {
    fontSize: 11,
    fontWeight: '700',
    color: PRIMARY_BLUE,
  },
  opsMiniBtn: {
    backgroundColor: PRIMARY_BLUE,
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 8,
  },
  opsMiniBtnText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  copySection: {
    paddingTop: 8,
    paddingBottom: 18,
  },
  slideTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: TEXT_DARK,
    letterSpacing: -0.3,
    marginBottom: 10,
  },
  slideDesc: {
    fontSize: 14,
    color: TEXT_MUTED,
    lineHeight: 22,
  },
  indicatorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 14,
  },
  indicatorHitArea: {
    paddingVertical: 6,
    paddingHorizontal: 2,
  },
  indicatorDash: {
    width: 18,
    height: 3.5,
    borderRadius: 2,
    backgroundColor: '#CBD5E1',
  },
  indicatorDashActive: {
    width: 24,
    backgroundColor: PRIMARY_BLUE,
  },
  footerBar: {
    paddingHorizontal: 28,
    paddingTop: 8,
  },
  splitFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  skipBtn: {
    paddingVertical: 12,
    paddingHorizontal: 4,
  },
  skipText: {
    fontSize: 15,
    fontWeight: '700',
    color: TEXT_DARK,
  },
  nextArrowBtn: {
    width: 52,
    height: 48,
    borderRadius: 12,
    backgroundColor: PRIMARY_BLUE,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: PRIMARY_BLUE,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 10,
    elevation: 4,
  },
  getStartedBtn: {
    width: '100%',
    height: 52,
    borderRadius: 12,
    backgroundColor: PRIMARY_BLUE,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: PRIMARY_BLUE,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 10,
    elevation: 4,
  },
  getStartedText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
});
