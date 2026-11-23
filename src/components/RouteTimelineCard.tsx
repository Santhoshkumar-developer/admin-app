import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { Colors, Shadows } from '../theme/colors';

interface RouteTimelineCardProps {
  pickupAddress: string;
  pickupMeta: string; // e.g., "1 | Lift Absent | 50 Meters"
  dropAddress: string;
  dropMeta: string;   // e.g., "4 | Lift Absent | 50 Meters"
  distanceKm?: number;
  isLongDistance?: boolean;
}

function parseMetaParts(meta: string): {
  floor: string;
  lift: string;
  parking: string;
} {
  const parts = (meta || '').split('|').map(s => s.trim());
  return {
    floor: parts[0] ? `Floor ${parts[0]}` : 'Ground Floor',
    lift: parts[1] || 'Lift N/A',
    parking: parts[2] || '0 Meters',
  };
}

export const RouteTimelineCard: React.FC<RouteTimelineCardProps> = ({
  pickupAddress,
  pickupMeta,
  dropAddress,
  dropMeta,
  distanceKm,
  isLongDistance,
}) => {
  const pickupInfo = parseMetaParts(pickupMeta);
  const dropInfo = parseMetaParts(dropMeta);

  return (
    <View style={styles.card}>
      <View style={styles.cardHeaderRow}>
        <View style={styles.headerTitleCluster}>
          <MaterialCommunityIcons
            name="map-marker-path"
            size={20}
            color={Colors.brandBlue}
          />
          <Text style={styles.cardTitle}>Shifting Route & Access Logistics</Text>
        </View>
        {typeof distanceKm === 'number' && (
          <View
            style={[
              styles.distanceBadge,
              isLongDistance && styles.longDistanceBadge,
            ]}
          >
            <Text
              style={[
                styles.distanceText,
                isLongDistance && styles.longDistanceText,
              ]}
            >
              {distanceKm} km{isLongDistance ? ' • Long Distance' : ''}
            </Text>
          </View>
        )}
      </View>

      {/* Pickup Node */}
      <View style={styles.timelineRow}>
        <View style={styles.timelineAxis}>
          <View style={[styles.nodeDot, styles.pickupDot]}>
            <Ionicons name="arrow-up" size={12} color={Colors.white} />
          </View>
          <View style={styles.connectorLine} />
        </View>

        <View style={styles.nodeContent}>
          <View style={styles.labelRow}>
            <Text style={styles.pointTypeLabel}>PICK-UP LOCATION</Text>
            <Ionicons name="location" size={16} color={Colors.brandBlue} />
          </View>
          <Text style={styles.addressText}>{pickupAddress}</Text>
          <Text style={styles.rawMetaSubtitle}>
            Pick-up (Floor | Lift Status | Parking Distance): {pickupMeta}
          </Text>

          <View style={styles.chipsRow}>
            <View style={styles.metaChip}>
              <MaterialCommunityIcons
                name="stairs"
                size={13}
                color={Colors.textSecondary}
              />
              <Text style={styles.metaChipText}>{pickupInfo.floor}</Text>
            </View>
            <View
              style={[
                styles.metaChip,
                pickupInfo.lift.toLowerCase().includes('absent')
                  ? styles.chipWarn
                  : styles.chipOk,
              ]}
            >
              <MaterialCommunityIcons
                name="elevator-passenger"
                size={13}
                color={
                  pickupInfo.lift.toLowerCase().includes('absent')
                    ? Colors.amberDark
                    : Colors.emeraldDark
                }
              />
              <Text
                style={[
                  styles.metaChipText,
                  pickupInfo.lift.toLowerCase().includes('absent')
                    ? { color: Colors.amberDark }
                    : { color: Colors.emeraldDark },
                ]}
              >
                {pickupInfo.lift}
              </Text>
            </View>
            <View style={styles.metaChip}>
              <MaterialCommunityIcons
                name="truck-fast-outline"
                size={13}
                color={Colors.textSecondary}
              />
              <Text style={styles.metaChipText}>{pickupInfo.parking}</Text>
            </View>
          </View>
        </View>
      </View>

      {/* Drop Node */}
      <View style={styles.timelineRow}>
        <View style={styles.timelineAxis}>
          <View style={[styles.nodeDot, styles.dropDot]}>
            <Ionicons name="location-sharp" size={12} color={Colors.white} />
          </View>
        </View>

        <View style={[styles.nodeContent, { paddingBottom: 0 }]}>
          <View style={styles.labelRow}>
            <Text style={[styles.pointTypeLabel, { color: Colors.emeraldDark }]}>
              DROP LOCATION
            </Text>
            <Ionicons name="location" size={16} color={Colors.emerald} />
          </View>
          <Text style={styles.addressText}>{dropAddress}</Text>
          <Text style={styles.rawMetaSubtitle}>
            Drop (Floor | Lift Status | Parking Distance): {dropMeta}
          </Text>

          <View style={styles.chipsRow}>
            <View style={styles.metaChip}>
              <MaterialCommunityIcons
                name="stairs"
                size={13}
                color={Colors.textSecondary}
              />
              <Text style={styles.metaChipText}>{dropInfo.floor}</Text>
            </View>
            <View
              style={[
                styles.metaChip,
                dropInfo.lift.toLowerCase().includes('absent')
                  ? styles.chipWarn
                  : styles.chipOk,
              ]}
            >
              <MaterialCommunityIcons
                name="elevator-passenger"
                size={13}
                color={
                  dropInfo.lift.toLowerCase().includes('absent')
                    ? Colors.amberDark
                    : Colors.emeraldDark
                }
              />
              <Text
                style={[
                  styles.metaChipText,
                  dropInfo.lift.toLowerCase().includes('absent')
                    ? { color: Colors.amberDark }
                    : { color: Colors.emeraldDark },
                ]}
              >
                {dropInfo.lift}
              </Text>
            </View>
            <View style={styles.metaChip}>
              <MaterialCommunityIcons
                name="truck-fast-outline"
                size={13}
                color={Colors.textSecondary}
              />
              <Text style={styles.metaChipText}>{dropInfo.parking}</Text>
            </View>
          </View>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: Colors.surface,
    borderRadius: 18,
    padding: 18,
    borderWidth: 1,
    borderColor: Colors.border,
    ...Shadows.card,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderSubtle,
  },
  headerTitleCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  distanceBadge: {
    backgroundColor: Colors.brandBlueLight,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  longDistanceBadge: {
    backgroundColor: Colors.orangeTagBg,
  },
  distanceText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.brandBlue,
  },
  longDistanceText: {
    color: Colors.orangeTag,
  },
  timelineRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  timelineAxis: {
    width: 28,
    alignItems: 'center',
    marginRight: 12,
  },
  nodeDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pickupDot: {
    backgroundColor: Colors.brandBlue,
  },
  dropDot: {
    backgroundColor: Colors.emerald,
  },
  connectorLine: {
    flex: 1,
    width: 2,
    backgroundColor: Colors.border,
    marginVertical: 4,
  },
  nodeContent: {
    flex: 1,
    paddingBottom: 20,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  pointTypeLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.brandBlue,
    letterSpacing: 0.6,
  },
  addressText: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.textPrimary,
    lineHeight: 20,
    marginBottom: 4,
  },
  rawMetaSubtitle: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textSecondary,
    marginBottom: 8,
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  metaChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.surfaceMuted,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  chipWarn: {
    backgroundColor: Colors.amberLight,
    borderColor: Colors.amberBorder,
  },
  chipOk: {
    backgroundColor: Colors.emeraldLight,
    borderColor: Colors.emerald,
  },
  metaChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
});
