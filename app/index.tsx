import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  Image,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  Platform,
  StatusBar as RNStatusBar,
  NativeSyntheticEvent,
  NativeScrollEvent,
  ImageSourcePropType,
  useWindowDimensions,
} from 'react-native';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAdminStore } from '../src/store/adminStore';
import { PreLoginGateScreen } from '../src/components/PreLoginGateScreen';
import {
  checkStartupGate,
  getHasSeenOnboarding,
  markOnboardingSeen,
  StartupGateStatus,
} from '../src/utils/startupGate';

const HORIZONTAL_LOGO = require('../assets/logo-horizontal.png');

const BRAND_NAVY = '#0F2B6B';
const DARK_CTA = '#18181B';
const TEXT_DARK = '#0F172A';
const TEXT_MUTED = '#64748B';
const DOT_INACTIVE = '#CBD5E1';
const PILL_BORDER = '#E2E8F0';

interface OnboardingSlide {
  id: string;
  title: string;
  description: string;
  image: ImageSourcePropType;
}

const SLIDES: OnboardingSlide[] = [
  {
    id: 'packers-movers',
    title: 'Welcome to Packer Solutions!',
    description:
      'Safe, organized home and office shifting with verified packing crews and real-time order dispatch.',
    image: require('../assets/onboarding-packers-movers.jpg'),
  },
  {
    id: 'transportation',
    title: 'Smart Fleet & Transportation',
    description:
      'Assign trucks, track live intercity routes, and manage vehicle capacity seamlessly from one place.',
    image: require('../assets/onboarding-transportation.jpg'),
  },
  {
    id: 'parcel',
    title: 'Fast & Tracked Parcel Delivery',
    description:
      'Door-to-door parcel pickups, instant status alerts, and verified proof of delivery at every stop.',
    image: require('../assets/onboarding-parcel.jpg'),
  },
];

/**
 * Screen 0.1 - Startup Gatekeeper, Splash Screen & 3-Slide Service Onboarding
 * 1. Shows centered horizontal Packer Solutions logo on pure white splash while checking gates & session.
 * 2. Checks remote app gate (Force Update / Maintenance / Offline).
 * 3. Validates existing Admin Session; routes directly to /(tabs)/orders if signed in.
 * 4. If onboarding was already seen, routes directly to /login; otherwise shows the 3-slide service carousel.
 */
export default function SplashScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();

  const topInset = Math.max(
    insets.top,
    Platform.OS === 'android' ? RNStatusBar.currentHeight || 28 : 44
  );
  const bottomInset = Math.max(insets.bottom, 20);

  const isCompactHeight = screenHeight < 700;
  const splashLogoWidth = Math.min(screenWidth * 0.7, 290);
  const splashLogoHeight = Math.round(splashLogoWidth * 0.36);
  const headerLogoWidth = Math.min(screenWidth * 0.44, 172);
  const headerLogoHeight = Math.round(headerLogoWidth * 0.36);
  const illustrationWidth = Math.min(screenWidth - 48, 360);
  const illustrationHeight = Math.min(
    screenHeight * (isCompactHeight ? 0.33 : 0.38),
    illustrationWidth * 0.88,
    330
  );

  const initializeAndValidateSession = useAdminStore(
    state => state.initializeAndValidateSession
  );

  const [checkingSession, setCheckingSession] = useState(true);
  const [retryingGate, setRetryingGate] = useState(false);
  const [gateStatus, setGateStatus] = useState<StartupGateStatus>({ status: 'ok' });
  const [activeIndex, setActiveIndex] = useState(0);
  const flatListRef = useRef<FlatList<OnboardingSlide>>(null);
  const isMountedRef = useRef(true);

  const runStartupFlow = useCallback(async () => {
    const minSplashDelay = new Promise<void>(resolve =>
      setTimeout(resolve, 1400)
    );

    const [gate, hasValidSession, hasSeenOnboarding] = await Promise.all([
      checkStartupGate(),
      initializeAndValidateSession(),
      getHasSeenOnboarding(),
      minSplashDelay,
    ]);

    if (!isMountedRef.current) return;

    if (gate.status !== 'ok') {
      setGateStatus(gate);
      setCheckingSession(false);
      setRetryingGate(false);
      return;
    }

    setGateStatus({ status: 'ok' });
    setRetryingGate(false);

    if (hasValidSession) {
      router.replace('/(tabs)/orders');
    } else if (hasSeenOnboarding) {
      router.replace('/login');
    } else {
      setCheckingSession(false);
    }
  }, [initializeAndValidateSession, router]);

  useEffect(() => {
    isMountedRef.current = true;
    runStartupFlow();
    return () => {
      isMountedRef.current = false;
    };
  }, [runStartupFlow]);

  const handleRetryGate = () => {
    setRetryingGate(true);
    runStartupFlow();
  };

  const handleScrollEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const offsetX = e.nativeEvent.contentOffset.x;
    const index = Math.round(offsetX / screenWidth);
    if (index >= 0 && index < SLIDES.length) {
      setActiveIndex(index);
    }
  };

  const goToSlide = (index: number) => {
    flatListRef.current?.scrollToIndex({ index, animated: true });
    setActiveIndex(index);
  };

  const finishOnboarding = async () => {
    await markOnboardingSeen();
    router.replace('/login');
  };

  if (checkingSession) {
    return (
      <View style={styles.splashScreen}>
        <StatusBar style="dark" />
        <Image
          source={HORIZONTAL_LOGO}
          style={{ width: splashLogoWidth, height: splashLogoHeight }}
          resizeMode="contain"
          accessibilityLabel="Packer Solutions Logo"
        />
        <ActivityIndicator
          size="small"
          color={BRAND_NAVY}
          style={styles.splashLoader}
        />
      </View>
    );
  }

  if (gateStatus.status === 'maintenance') {
    return (
      <PreLoginGateScreen
        mode="maintenance"
        message={gateStatus.message}
        retrying={retryingGate}
        onRetry={handleRetryGate}
      />
    );
  }

  if (gateStatus.status === 'force_update') {
    return (
      <PreLoginGateScreen
        mode="force_update"
        minVersion={gateStatus.minVersion}
        updateUrl={gateStatus.updateUrl}
      />
    );
  }

  if (gateStatus.status === 'offline') {
    return (
      <PreLoginGateScreen
        mode="offline"
        message={gateStatus.message}
        retrying={retryingGate}
        onRetry={handleRetryGate}
      />
    );
  }

  return (
    <View style={styles.screen}>
      <StatusBar style="dark" />

      {/* Top Header: Horizontal Logo + Skip Pill */}
      <View style={[styles.topBar, { paddingTop: topInset + 8 }]}>
        <Image
          source={HORIZONTAL_LOGO}
          style={{ width: headerLogoWidth, height: headerLogoHeight }}
          resizeMode="contain"
          accessibilityLabel="Packer Solutions"
        />

        <TouchableOpacity
          style={styles.skipPill}
          onPress={finishOnboarding}
          activeOpacity={0.75}
          accessibilityLabel="Skip onboarding"
        >
          <Ionicons name="language-outline" size={14} color={TEXT_MUTED} />
          <Text style={styles.skipPillText}>Skip</Text>
        </TouchableOpacity>
      </View>

      {/* Swipeable 3-Slide Service Carousel */}
      <FlatList
        ref={flatListRef}
        data={SLIDES}
        keyExtractor={item => item.id}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        bounces={false}
        onMomentumScrollEnd={handleScrollEnd}
        getItemLayout={(_, index) => ({
          length: screenWidth,
          offset: screenWidth * index,
          index,
        })}
        renderItem={({ item }) => (
          <View style={[styles.slidePage, { width: screenWidth }]}>
            <View style={styles.illustrationSection}>
              <Image
                source={item.image}
                style={{
                  width: illustrationWidth,
                  height: illustrationHeight,
                }}
                resizeMode="contain"
                accessibilityLabel={item.title}
              />
            </View>

            <View style={styles.copySection}>
              <Text
                style={[
                  styles.slideTitle,
                  isCompactHeight && styles.slideTitleCompact,
                ]}
              >
                {item.title}
              </Text>
              <Text style={styles.slideDesc}>{item.description}</Text>
            </View>
          </View>
        )}
      />

      {/* Centered Pill + Dot Pagination Indicator */}
      <View style={styles.indicatorRow}>
        {SLIDES.map((slide, idx) => {
          const isActive = idx === activeIndex;
          return (
            <TouchableOpacity
              key={slide.id}
              onPress={() => goToSlide(idx)}
              activeOpacity={0.8}
              style={styles.indicatorHitArea}
              accessibilityLabel={`Go to slide ${idx + 1}`}
            >
              <View
                style={[
                  styles.indicatorDot,
                  isActive && styles.indicatorPillActive,
                ]}
              />
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Bottom Action Footer */}
      <View style={[styles.footerBar, { paddingBottom: bottomInset + 12 }]}>
        <TouchableOpacity
          style={styles.primaryCtaBtn}
          onPress={finishOnboarding}
          activeOpacity={0.88}
        >
          <Text style={styles.primaryCtaText}>Access Your Account</Text>
        </TouchableOpacity>

        <View style={styles.footerSubRow}>
          <Text style={styles.footerSubText}>Registered Admin or Partner? </Text>
          <TouchableOpacity onPress={finishOnboarding} activeOpacity={0.7}>
            <Text style={styles.footerSubLink}>Sign In</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  splashScreen: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  splashLoader: {
    marginTop: 28,
  },
  screen: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  topBar: {
    paddingHorizontal: 20,
    paddingBottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  skipPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: PILL_BORDER,
    backgroundColor: '#FFFFFF',
  },
  skipPillText: {
    fontSize: 13,
    fontWeight: '500',
    color: TEXT_MUTED,
  },
  slidePage: {
    flex: 1,
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    paddingBottom: 8,
  },
  illustrationSection: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  copySection: {
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingTop: 8,
  },
  slideTitle: {
    fontSize: 24,
    fontWeight: '700',
    color: TEXT_DARK,
    textAlign: 'center',
    letterSpacing: -0.3,
    marginBottom: 10,
  },
  slideTitleCompact: {
    fontSize: 21,
    marginBottom: 8,
  },
  slideDesc: {
    fontSize: 14,
    lineHeight: 21,
    color: TEXT_MUTED,
    textAlign: 'center',
    maxWidth: 320,
  },
  indicatorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 18,
    gap: 6,
  },
  indicatorHitArea: {
    paddingVertical: 6,
    paddingHorizontal: 2,
  },
  indicatorDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: DOT_INACTIVE,
  },
  indicatorPillActive: {
    width: 24,
    backgroundColor: DARK_CTA,
  },
  footerBar: {
    paddingHorizontal: 24,
    gap: 16,
  },
  primaryCtaBtn: {
    height: 54,
    borderRadius: 27,
    backgroundColor: DARK_CTA,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.14,
    shadowRadius: 12,
    elevation: 4,
  },
  primaryCtaText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
    letterSpacing: 0.2,
  },
  footerSubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  footerSubText: {
    fontSize: 13,
    color: TEXT_MUTED,
  },
  footerSubLink: {
    fontSize: 13,
    fontWeight: '700',
    color: TEXT_DARK,
  },
});
