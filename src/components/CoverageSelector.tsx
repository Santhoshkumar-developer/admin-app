import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Switch,
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useAdminStore } from '../store/adminStore';
import { SEED_CITY_STATES } from '../data/indianCitiesStates';
import { Colors } from '../theme/colors';
import { VendorServiceCoverage } from '../types/models';

export const POPULAR_CITIES = [
  'Coimbatore',
  'Tiruppur',
  'Chennai',
  'Bengaluru',
  'Salem',
  'Erode',
  'Madurai',
  'Trichy',
  'Kochi',
  'Hyderabad',
  'Mumbai',
  'Pune',
  'Delhi NCR',
  'Namakkal',
  'Karur',
];

const DELIVERY_PRESETS: { label: string; cities: string[] }[] = [
  {
    label: 'Tamil Nadu Hubs',
    cities: [
      'Coimbatore',
      'Chennai',
      'Madurai',
      'Salem',
      'Trichy',
      'Erode',
      'Tiruppur',
      'Vellore',
    ],
  },
  {
    label: 'South India Metros',
    cities: ['Chennai', 'Bengaluru', 'Hyderabad', 'Kochi', 'Coimbatore', 'Mysuru'],
  },
  {
    label: 'Major India Metros',
    cities: [
      'Chennai',
      'Bengaluru',
      'Hyderabad',
      'Mumbai',
      'Pune',
      'Delhi NCR',
      'Kolkata',
      'Ahmedabad',
    ],
  },
];

const RADIUS_OPTIONS = [15, 30, 50, 75];

interface CoverageSelectorProps {
  value: VendorServiceCoverage;
  onChange: (next: VendorServiceCoverage) => void;
  disabled?: boolean;
}

export const CoverageSelector: React.FC<CoverageSelectorProps> = ({
  value,
  onChange,
  disabled = false,
}) => {
  const storeCityStates = useAdminStore(s => s.cityStates);
  const [intraCustomCity, setIntraCustomCity] = useState('');
  const [pickupCustomCity, setPickupCustomCity] = useState('');
  const [deliveryCustomCity, setDeliveryCustomCity] = useState('');

  const masterCityStates = useMemo(() => {
    const source =
      storeCityStates.length > 0 ? storeCityStates : SEED_CITY_STATES;
    return source.filter(c => c.active && !c.is_deleted);
  }, [storeCityStates]);

  const getMasterSuggestions = (query: string, existing: string[]) => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const existingSet = new Set(existing.map(c => c.trim().toLowerCase()));
    return masterCityStates
      .filter(
        item =>
          !existingSet.has(item.city.trim().toLowerCase()) &&
          (item.city.toLowerCase().includes(q) ||
            item.state.toLowerCase().includes(q))
      )
      .slice(0, 6);
  };

  const renderMasterSuggestions = (
    query: string,
    existing: string[],
    onPick: (cityName: string) => void
  ) => {
    const matches = getMasterSuggestions(query, existing);
    if (matches.length === 0) return null;
    return (
      <View style={styles.suggestionsWrap}>
        {matches.map(m => (
          <TouchableOpacity
            key={m.city_id}
            style={styles.suggestionPill}
            onPress={() => onPick(m.city)}
            activeOpacity={0.8}
          >
            <Ionicons name="add-circle" size={14} color={Colors.brandBlue} />
            <Text style={styles.suggestionCity}>{m.city}</Text>
            <Text style={styles.suggestionState}>· {m.state}</Text>
          </TouchableOpacity>
        ))}
      </View>
    );
  };

  const toggleCityInList = (list: string[], city: string): string[] => {
    if (list.includes(city)) {
      return list.filter(c => c !== city);
    }
    return [...list, city];
  };

  const addCustomCityToList = (
    raw: string,
    list: string[],
    setter: (nextList: string[]) => void,
    clearInput: () => void
  ) => {
    const trimmed = raw.trim();
    if (!trimmed) return;
    if (!list.some(c => c.toLowerCase() === trimmed.toLowerCase())) {
      setter([...list, trimmed]);
    }
    clearInput();
  };

  const renderCityChipList = (
    selected: string[],
    onToggle: (city: string) => void
  ) => {
    const combined = Array.from(new Set([...POPULAR_CITIES, ...selected]));
    return (
      <View style={styles.chipsWrap}>
        {combined.map(city => {
          const isSelected = selected.includes(city);
          return (
            <TouchableOpacity
              key={city}
              disabled={disabled}
              style={[
                styles.cityChip,
                isSelected && styles.cityChipActive,
                disabled && styles.chipDisabled,
              ]}
              onPress={() => onToggle(city)}
              activeOpacity={0.8}
            >
              <Ionicons
                name={isSelected ? 'checkmark-circle' : 'add-circle-outline'}
                size={14}
                color={isSelected ? Colors.white : Colors.textSecondary}
              />
              <Text
                style={[
                  styles.cityChipText,
                  isSelected && styles.cityChipTextActive,
                ]}
              >
                {city}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    );
  };

  return (
    <View style={styles.container}>
      {/* INTRA-CITY COVERAGE CARD */}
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
              <Text style={styles.modeTitle}>Intra-City (Local Shifting)</Text>
              <Text style={styles.modeSubtitle}>
                Same-city pickup & delivery within local hub radius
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

            <View style={styles.subHeaderRow}>
              <Text style={styles.subLabel}>INTRA-CITY SERVICE CITIES *</Text>
              <Text style={styles.countTag}>
                {value.intra_city_cities.length} selected
              </Text>
            </View>

            {renderCityChipList(value.intra_city_cities, city =>
              onChange({
                ...value,
                intra_city_cities: toggleCityInList(
                  value.intra_city_cities,
                  city
                ),
              })
            )}

            {!disabled && (
              <>
                <View style={styles.customAddRow}>
                  <TextInput
                    style={styles.customInput}
                    value={intraCustomCity}
                    onChangeText={setIntraCustomCity}
                    placeholder="Search or add local city..."
                    placeholderTextColor={Colors.textMuted}
                    onSubmitEditing={() =>
                      addCustomCityToList(
                        intraCustomCity,
                        value.intra_city_cities,
                        next => onChange({ ...value, intra_city_cities: next }),
                        () => setIntraCustomCity('')
                      )
                    }
                  />
                  <TouchableOpacity
                    style={styles.addPillBtn}
                    onPress={() =>
                      addCustomCityToList(
                        intraCustomCity,
                        value.intra_city_cities,
                        next => onChange({ ...value, intra_city_cities: next }),
                        () => setIntraCustomCity('')
                      )
                    }
                  >
                    <Ionicons name="add" size={16} color={Colors.white} />
                    <Text style={styles.addPillBtnText}>Add</Text>
                  </TouchableOpacity>
                </View>
                {renderMasterSuggestions(
                  intraCustomCity,
                  value.intra_city_cities,
                  city =>
                    addCustomCityToList(
                      city,
                      value.intra_city_cities,
                      next => onChange({ ...value, intra_city_cities: next }),
                      () => setIntraCustomCity('')
                    )
                )}
              </>
            )}

            <Text style={[styles.subLabel, { marginTop: 10 }]}>
              LOCAL PICKUP & DELIVERY RADIUS
            </Text>
            <View style={styles.radiusRow}>
              {RADIUS_OPTIONS.map(km => {
                const active = (value.intra_city_radius_km || 30) === km;
                return (
                  <TouchableOpacity
                    key={km}
                    disabled={disabled}
                    style={[
                      styles.radiusChip,
                      active && styles.radiusChipActive,
                    ]}
                    onPress={() =>
                      onChange({ ...value, intra_city_radius_km: km })
                    }
                  >
                    <Text
                      style={[
                        styles.radiusChipText,
                        active && styles.radiusChipTextActive,
                      ]}
                    >
                      Up to {km} km
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        )}
      </View>

      {/* INTER-CITY COVERAGE CARD */}
      <View
        style={[
          styles.modeCard,
          value.inter_city_enabled && styles.modeCardActive,
        ]}
      >
        <View style={styles.modeHeaderRow}>
          <View style={styles.modeTitleCluster}>
            <View
              style={[
                styles.iconCircle,
                {
                  backgroundColor: value.inter_city_enabled
                    ? Colors.brandOrangeLight
                    : Colors.surfaceMuted,
                },
              ]}
            >
              <MaterialCommunityIcons
                name="highway"
                size={20}
                color={
                  value.inter_city_enabled
                    ? Colors.brandOrange
                    : Colors.textMuted
                }
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.modeTitle}>Inter-City (Outstation Moves)</Text>
              <Text style={styles.modeSubtitle}>
                Define origin pickup hubs & destination delivery coverage
              </Text>
            </View>
          </View>
          <Switch
            value={value.inter_city_enabled}
            disabled={disabled}
            onValueChange={enabled => {
              const nextPickup =
                enabled && value.inter_city_pickup_cities.length === 0
                  ? [...value.intra_city_cities]
                  : value.inter_city_pickup_cities;
              onChange({
                ...value,
                inter_city_enabled: enabled,
                inter_city_pickup_cities: nextPickup,
              });
            }}
            trackColor={{ false: Colors.border, true: Colors.brandBlueSoft }}
            thumbColor={
              value.inter_city_enabled ? Colors.brandBlue : Colors.textMuted
            }
          />
        </View>

        {value.inter_city_enabled && (
          <View style={styles.modeBody}>
            <View style={styles.dashedDivider} />

            {/* INTER-CITY PICKUP CITIES */}
            <View style={styles.subHeaderRow}>
              <View style={styles.pinHeaderCluster}>
                <Ionicons
                  name="arrow-up-circle"
                  size={15}
                  color={Colors.emeraldDark}
                />
                <Text style={styles.subLabel}>INTER-CITY PICKUP CITIES *</Text>
              </View>
              <View style={styles.subRightCluster}>
                {!disabled && value.intra_city_cities.length > 0 && (
                  <TouchableOpacity
                    style={styles.copyLinkBtn}
                    onPress={() =>
                      onChange({
                        ...value,
                        inter_city_pickup_cities: Array.from(
                          new Set([
                            ...value.inter_city_pickup_cities,
                            ...value.intra_city_cities,
                          ])
                        ),
                      })
                    }
                  >
                    <Text style={styles.copyLinkText}>Copy Local</Text>
                  </TouchableOpacity>
                )}
                <Text style={styles.countTag}>
                  {value.inter_city_pickup_cities.length}
                </Text>
              </View>
            </View>

            {renderCityChipList(value.inter_city_pickup_cities, city =>
              onChange({
                ...value,
                inter_city_pickup_cities: toggleCityInList(
                  value.inter_city_pickup_cities,
                  city
                ),
              })
            )}

            {!disabled && (
              <>
                <View style={styles.customAddRow}>
                  <TextInput
                    style={styles.customInput}
                    value={pickupCustomCity}
                    onChangeText={setPickupCustomCity}
                    placeholder="Search or add pickup city..."
                    placeholderTextColor={Colors.textMuted}
                    onSubmitEditing={() =>
                      addCustomCityToList(
                        pickupCustomCity,
                        value.inter_city_pickup_cities,
                        next =>
                          onChange({ ...value, inter_city_pickup_cities: next }),
                        () => setPickupCustomCity('')
                      )
                    }
                  />
                  <TouchableOpacity
                    style={styles.addPillBtn}
                    onPress={() =>
                      addCustomCityToList(
                        pickupCustomCity,
                        value.inter_city_pickup_cities,
                        next =>
                          onChange({ ...value, inter_city_pickup_cities: next }),
                        () => setPickupCustomCity('')
                      )
                    }
                  >
                    <Ionicons name="add" size={16} color={Colors.white} />
                    <Text style={styles.addPillBtnText}>Add</Text>
                  </TouchableOpacity>
                </View>
                {renderMasterSuggestions(
                  pickupCustomCity,
                  value.inter_city_pickup_cities,
                  city =>
                    addCustomCityToList(
                      city,
                      value.inter_city_pickup_cities,
                      next =>
                        onChange({ ...value, inter_city_pickup_cities: next }),
                      () => setPickupCustomCity('')
                    )
                )}
              </>
            )}

            <View style={[styles.dashedDivider, { marginVertical: 14 }]} />

            {/* INTER-CITY DELIVERY CITIES */}
            <View style={styles.subHeaderRow}>
              <View style={styles.pinHeaderCluster}>
                <Ionicons
                  name="arrow-down-circle"
                  size={15}
                  color={Colors.brandOrange}
                />
                <Text style={styles.subLabel}>
                  INTER-CITY DELIVERY COVERAGE *
                </Text>
              </View>
              <Text style={styles.countTag}>
                {value.inter_city_pan_india_delivery
                  ? 'Pan-India'
                  : `${value.inter_city_delivery_cities.length} cities`}
              </Text>
            </View>

            {/* Pan-India Toggle */}
            <TouchableOpacity
              disabled={disabled}
              activeOpacity={0.85}
              onPress={() =>
                onChange({
                  ...value,
                  inter_city_pan_india_delivery:
                    !value.inter_city_pan_india_delivery,
                })
              }
              style={[
                styles.panIndiaCard,
                value.inter_city_pan_india_delivery && styles.panIndiaCardActive,
              ]}
            >
              <View style={{ flex: 1 }}>
                <Text
                  style={[
                    styles.panIndiaTitle,
                    value.inter_city_pan_india_delivery && {
                      color: Colors.brandBlueDark,
                    },
                  ]}
                >
                  Pan-India Delivery Coverage
                </Text>
                <Text style={styles.panIndiaSub}>
                  Vendor delivers outstation loads to all major Indian cities
                </Text>
              </View>
              <Ionicons
                name={
                  value.inter_city_pan_india_delivery
                    ? 'checkbox'
                    : 'square-outline'
                }
                size={22}
                color={
                  value.inter_city_pan_india_delivery
                    ? Colors.brandBlue
                    : Colors.textMuted
                }
              />
            </TouchableOpacity>

            {!value.inter_city_pan_india_delivery && (
              <>
                {!disabled && (
                  <View style={styles.presetsRow}>
                    {DELIVERY_PRESETS.map(preset => (
                      <TouchableOpacity
                        key={preset.label}
                        style={styles.presetPill}
                        onPress={() =>
                          onChange({
                            ...value,
                            inter_city_delivery_cities: Array.from(
                              new Set([
                                ...value.inter_city_delivery_cities,
                                ...preset.cities,
                              ])
                            ),
                          })
                        }
                      >
                        <Ionicons
                          name="flash-outline"
                          size={12}
                          color={Colors.brandOrange}
                        />
                        <Text style={styles.presetPillText}>
                          + {preset.label}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}

                {renderCityChipList(value.inter_city_delivery_cities, city =>
                  onChange({
                    ...value,
                    inter_city_delivery_cities: toggleCityInList(
                      value.inter_city_delivery_cities,
                      city
                    ),
                  })
                )}

                {!disabled && (
                  <>
                    <View style={styles.customAddRow}>
                      <TextInput
                        style={styles.customInput}
                        value={deliveryCustomCity}
                        onChangeText={setDeliveryCustomCity}
                        placeholder="Search or add delivery city..."
                        placeholderTextColor={Colors.textMuted}
                        onSubmitEditing={() =>
                          addCustomCityToList(
                            deliveryCustomCity,
                            value.inter_city_delivery_cities,
                            next =>
                              onChange({
                                ...value,
                                inter_city_delivery_cities: next,
                              }),
                            () => setDeliveryCustomCity('')
                          )
                        }
                      />
                      <TouchableOpacity
                        style={styles.addPillBtn}
                        onPress={() =>
                          addCustomCityToList(
                            deliveryCustomCity,
                            value.inter_city_delivery_cities,
                            next =>
                              onChange({
                                ...value,
                                inter_city_delivery_cities: next,
                              }),
                            () => setDeliveryCustomCity('')
                          )
                        }
                      >
                        <Ionicons name="add" size={16} color={Colors.white} />
                        <Text style={styles.addPillBtnText}>Add</Text>
                      </TouchableOpacity>
                    </View>
                    {renderMasterSuggestions(
                      deliveryCustomCity,
                      value.inter_city_delivery_cities,
                      city =>
                        addCustomCityToList(
                          city,
                          value.inter_city_delivery_cities,
                          next =>
                            onChange({
                              ...value,
                              inter_city_delivery_cities: next,
                            }),
                          () => setDeliveryCustomCity('')
                        )
                    )}
                  </>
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
  pinHeaderCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flex: 1,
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
  copyLinkBtn: {
    backgroundColor: Colors.brandBlueLight,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  copyLinkText: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.brandBlue,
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
  customAddRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 2,
  },
  customInput: {
    flex: 1,
    backgroundColor: Colors.surfaceMuted,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 14,
    paddingVertical: 9,
    fontSize: 13,
    color: Colors.textPrimary,
  },
  addPillBtn: {
    backgroundColor: Colors.navyDeep,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 9,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  addPillBtnText: {
    color: Colors.white,
    fontSize: 12,
    fontWeight: '700',
  },
  radiusRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 6,
  },
  radiusChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: Colors.surfaceMuted,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  radiusChipActive: {
    backgroundColor: Colors.brandBlueLight,
    borderColor: Colors.brandBlue,
  },
  radiusChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  radiusChipTextActive: {
    color: Colors.brandBlueDark,
  },
  panIndiaCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: Colors.surfaceMuted,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 10,
  },
  panIndiaCardActive: {
    backgroundColor: Colors.brandBlueLight,
    borderColor: Colors.brandBlue,
  },
  panIndiaTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  panIndiaSub: {
    fontSize: 11,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  presetsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 10,
  },
  presetPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.brandOrangeLight,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: Colors.amberBorder,
  },
  presetPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.brandOrange,
  },
  suggestionsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 8,
  },
  suggestionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.brandBlueLight,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: Colors.brandBlueSoft,
  },
  suggestionCity: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.brandBlueDark,
  },
  suggestionState: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
});
