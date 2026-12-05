import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Switch,
  ScrollView,
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useAdminStore } from '../store/adminStore';
import { SEED_CITY_STATES } from '../data/indianCitiesStates';
import { Colors } from '../theme/colors';
import { VendorServiceCoverage } from '../types/models';

interface CoverageSelectorProps {
  value: VendorServiceCoverage;
  onChange: (next: VendorServiceCoverage) => void;
  disabled?: boolean;
}

const DEFAULT_VISIBLE_COUNT = 18;

export const CoverageSelector: React.FC<CoverageSelectorProps> = ({
  value,
  onChange,
  disabled = false,
}) => {
  const storeCityStates = useAdminStore(s => s.cityStates);
  const [searchQuery, setSearchQuery] = useState('');
  const [stateFilter, setStateFilter] = useState<string>('All');
  const [showAllCities, setShowAllCities] = useState(false);

  const masterCityStates = useMemo(() => {
    const source =
      storeCityStates.length > 0 ? storeCityStates : SEED_CITY_STATES;
    return source.filter(c => c.active && !c.is_deleted);
  }, [storeCityStates]);

  const cityToStateMap = useMemo(() => {
    const map = new Map<string, string>();
    masterCityStates.forEach(item => {
      map.set(item.city.trim().toLowerCase(), item.state);
    });
    return map;
  }, [masterCityStates]);

  const availableStates = useMemo(() => {
    const set = new Set<string>();
    masterCityStates.forEach(item => {
      if (item.state.trim()) set.add(item.state.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [masterCityStates]);

  const filteredMasterCities = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return masterCityStates.filter(item => {
      if (stateFilter !== 'All' && item.state !== stateFilter) return false;
      if (!q) return true;
      return (
        item.city.toLowerCase().includes(q) ||
        item.state.toLowerCase().includes(q) ||
        item.city_id.toLowerCase().includes(q)
      );
    });
  }, [masterCityStates, searchQuery, stateFilter]);

  const isFiltering =
    searchQuery.trim().length > 0 || stateFilter !== 'All';

  const visibleMasterCities = useMemo(() => {
    if (isFiltering || showAllCities) return filteredMasterCities;
    return filteredMasterCities.slice(0, DEFAULT_VISIBLE_COUNT);
  }, [filteredMasterCities, isFiltering, showAllCities]);

  const toggleCity = (city: string) => {
    if (disabled) return;
    const exists = value.intra_city_cities.some(
      c => c.trim().toLowerCase() === city.trim().toLowerCase()
    );
    const nextCities = exists
      ? value.intra_city_cities.filter(
          c => c.trim().toLowerCase() !== city.trim().toLowerCase()
        )
      : [...value.intra_city_cities, city];
    onChange({
      ...value,
      intra_city_cities: nextCities,
    });
  };

  return (
    <View style={styles.container}>
      {/* CITY COVERAGE CARD */}
      <View
        style={[
          styles.modeCard,
          value.intra_city_enabled && styles.modeCardActive,
        ]}
      >
        <View style={styles.modeHeaderRow}>
          <View style={styles.modeTitleCluster}>
            <View
              style={[
                styles.iconCircle,
                {
                  backgroundColor: value.intra_city_enabled
                    ? Colors.brandBlueLight
                    : Colors.surfaceMuted,
                },
              ]}
            >
              <MaterialCommunityIcons
                name="home-city-outline"
                size={20}
                color={
                  value.intra_city_enabled
                    ? Colors.brandBlue
                    : Colors.textMuted
                }
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.modeTitle}>City Coverage</Text>
              <Text style={styles.modeSubtitle}>
                Select service cities from City-State Master
              </Text>
            </View>
          </View>
          <Switch
            value={value.intra_city_enabled}
            disabled={disabled}
            onValueChange={enabled =>
              onChange({ ...value, intra_city_enabled: enabled })
            }
            trackColor={{ false: Colors.border, true: Colors.brandBlueSoft }}
            thumbColor={
              value.intra_city_enabled ? Colors.brandBlue : Colors.textMuted
            }
          />
        </View>

        {value.intra_city_enabled && (
          <View style={styles.modeBody}>
            <View style={styles.dashedDivider} />

            {/* SELECTED CITIES */}
            <View style={styles.subHeaderRow}>
              <Text style={styles.subLabel}>SELECTED SERVICE CITIES *</Text>
              <View style={styles.subRightCluster}>
                {!disabled && value.intra_city_cities.length > 0 && (
                  <TouchableOpacity
                    onPress={() =>
                      onChange({ ...value, intra_city_cities: [] })
                    }
                    style={styles.clearLinkBtn}
                  >
                    <Text style={styles.clearLinkText}>Clear</Text>
                  </TouchableOpacity>
                )}
                <Text style={styles.countTag}>
                  {value.intra_city_cities.length} selected
                </Text>
              </View>
            </View>

            {value.intra_city_cities.length > 0 ? (
              <View style={styles.chipsWrap}>
                {value.intra_city_cities.map(city => {
                  const st = cityToStateMap.get(city.trim().toLowerCase());
                  return (
                    <TouchableOpacity
                      key={city}
                      disabled={disabled}
                      style={[
                        styles.cityChip,
                        styles.cityChipActive,
                        disabled && styles.chipDisabled,
                      ]}
                      onPress={() => toggleCity(city)}
                      activeOpacity={0.8}
                    >
                      <Ionicons
                        name={disabled ? 'checkmark-circle' : 'close-circle'}
                        size={14}
                        color={Colors.white}
                      />
                      <Text
                        style={[
                          styles.cityChipText,
                          styles.cityChipTextActive,
                        ]}
                      >
                        {city}
                        {st ? ` · ${st}` : ''}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            ) : (
              <View style={styles.emptySelectedBox}>
                <Text style={styles.emptySelectedText}>
                  No cities selected yet. Pick cities from City-State Master
                  below.
                </Text>
              </View>
            )}

            {/* CITY-STATE MASTER PICKER */}
            {!disabled && (
              <>
                <View style={[styles.dashedDivider, { marginTop: 4 }]} />

                <View style={styles.subHeaderRow}>
                  <Text style={styles.subLabel}>CITY-STATE MASTER</Text>
                  <Text style={styles.masterCountText}>
                    {filteredMasterCities.length} available
                  </Text>
                </View>

                <View style={styles.searchWrap}>
                  <Ionicons
                    name="search"
                    size={16}
                    color={Colors.textMuted}
                  />
                  <TextInput
                    style={styles.searchInput}
                    value={searchQuery}
                    onChangeText={setSearchQuery}
                    placeholder="Search city or state..."
                    placeholderTextColor={Colors.textMuted}
                    autoCorrect={false}
                  />
                  {searchQuery.length > 0 && (
                    <TouchableOpacity onPress={() => setSearchQuery('')}>
                      <Ionicons
                        name="close-circle"
                        size={17}
                        color={Colors.textMuted}
                      />
                    </TouchableOpacity>
                  )}
                </View>

                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  style={styles.stateFilterScroll}
                  contentContainerStyle={styles.stateFilterContent}
                  keyboardShouldPersistTaps="handled"
                >
                  {['All', ...availableStates].map(st => {
                    const active = stateFilter === st;
                    return (
                      <TouchableOpacity
                        key={st}
                        style={[
                          styles.stateChip,
                          active && styles.stateChipActive,
                        ]}
                        onPress={() => setStateFilter(st)}
                        activeOpacity={0.8}
                      >
                        <Text
                          style={[
                            styles.stateChipText,
                            active && styles.stateChipTextActive,
                          ]}
                        >
                          {st}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>

                {visibleMasterCities.length > 0 ? (
                  <View style={styles.chipsWrap}>
                    {visibleMasterCities.map(item => {
                      const isSelected = value.intra_city_cities.some(
                        c =>
                          c.trim().toLowerCase() ===
                          item.city.trim().toLowerCase()
                      );
                      return (
                        <TouchableOpacity
                          key={item.city_id}
                          style={[
                            styles.cityChip,
                            isSelected && styles.cityChipActive,
                          ]}
                          onPress={() => toggleCity(item.city)}
                          activeOpacity={0.8}
                        >
                          <Ionicons
                            name={
                              isSelected
                                ? 'checkmark-circle'
                                : 'add-circle-outline'
                            }
                            size={14}
                            color={
                              isSelected ? Colors.white : Colors.textSecondary
                            }
                          />
                          <Text
                            style={[
                              styles.cityChipText,
                              isSelected && styles.cityChipTextActive,
                            ]}
                          >
                            {item.city}
                          </Text>
                          {stateFilter === 'All' && (
                            <Text
                              style={[
                                styles.chipStateTag,
                                isSelected && styles.chipStateTagActive,
                              ]}
                            >
                              · {item.state}
                            </Text>
                          )}
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                ) : (
                  <View style={styles.emptyMasterBox}>
                    <Text style={styles.emptyMasterText}>
                      No matching cities in City-State Master. Add new cities in
                      Masters → City & State.
                    </Text>
                  </View>
                )}

                {!isFiltering &&
                  filteredMasterCities.length > DEFAULT_VISIBLE_COUNT && (
                    <TouchableOpacity
                      style={styles.showMoreBtn}
                      onPress={() => setShowAllCities(prev => !prev)}
                      activeOpacity={0.8}
                    >
                      <Text style={styles.showMoreText}>
                        {showAllCities
                          ? 'Show fewer cities'
                          : `Show all ${filteredMasterCities.length} cities from Master`}
                      </Text>
                      <Ionicons
                        name={showAllCities ? 'chevron-up' : 'chevron-down'}
                        size={14}
                        color={Colors.brandBlue}
                      />
                    </TouchableOpacity>
                  )}
              </>
            )}
          </View>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    gap: 14,
  },
  modeCard: {
    backgroundColor: Colors.surface,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  modeCardActive: {
    borderColor: Colors.brandBlue,
    borderWidth: 1.5,
  },
  modeHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  modeTitleCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  iconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modeTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  modeSubtitle: {
    fontSize: 11,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  modeBody: {
    marginTop: 12,
  },
  dashedDivider: {
    borderBottomWidth: 1,
    borderStyle: 'dashed',
    borderBottomColor: Colors.border,
    marginBottom: 12,
  },
  subHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
    gap: 8,
  },
  subRightCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  subLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: Colors.textSecondary,
    letterSpacing: 0.4,
  },
  countTag: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.brandOrange,
  },
  masterCountText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.textMuted,
  },
  clearLinkBtn: {
    backgroundColor: Colors.surfaceMuted,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  clearLinkText: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
    marginBottom: 10,
  },
  cityChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.surfaceMuted,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  cityChipActive: {
    backgroundColor: Colors.navyDeep,
    borderColor: Colors.navyDeep,
  },
  chipDisabled: {
    opacity: 0.75,
  },
  cityChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  cityChipTextActive: {
    color: Colors.white,
    fontWeight: '700',
  },
  chipStateTag: {
    fontSize: 11,
    fontWeight: '500',
    color: Colors.textSecondary,
  },
  chipStateTagActive: {
    color: Colors.brandBlueLight,
  },
  emptySelectedBox: {
    backgroundColor: Colors.surfaceMuted,
    borderRadius: 10,
    padding: 10,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  emptySelectedText: {
    fontSize: 12,
    color: Colors.textSecondary,
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.surfaceMuted,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    color: Colors.textPrimary,
    paddingVertical: 0,
  },
  stateFilterScroll: {
    marginBottom: 10,
  },
  stateFilterContent: {
    gap: 6,
    paddingRight: 8,
  },
  stateChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: Colors.surfaceMuted,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  stateChipActive: {
    backgroundColor: Colors.brandBlueLight,
    borderColor: Colors.brandBlue,
  },
  stateChipText: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  stateChipTextActive: {
    color: Colors.brandBlueDark,
    fontWeight: '700',
  },
  emptyMasterBox: {
    backgroundColor: Colors.surfaceMuted,
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  emptyMasterText: {
    fontSize: 12,
    color: Colors.textSecondary,
    textAlign: 'center',
  },
  showMoreBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 6,
    marginTop: 2,
  },
  showMoreText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.brandBlue,
  },
});
