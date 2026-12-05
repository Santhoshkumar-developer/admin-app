import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Modal,
  FlatList,
  ScrollView,
  StyleSheet,
  KeyboardAvoidingView,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useAdminStore } from '../store/adminStore';
import { SEED_CITY_STATES } from '../data/indianCitiesStates';
import { Colors } from '../theme/colors';
import { CityStateMaster } from '../types/models';

interface CityPickerModalProps {
  visible: boolean;
  selectedCity?: string;
  onSelect: (item: CityStateMaster) => void;
  onClose: () => void;
  title?: string;
}

export const CityPickerModal: React.FC<CityPickerModalProps> = ({
  visible,
  selectedCity = '',
  onSelect,
  onClose,
  title = 'Select City',
}) => {
  const insets = useSafeAreaInsets();
  const storeCityStates = useAdminStore(s => s.cityStates);

  const [query, setQuery] = useState('');
  const [stateFilter, setStateFilter] = useState<string>('All');

  const activeCities = useMemo(() => {
    const source =
      storeCityStates.length > 0 ? storeCityStates : SEED_CITY_STATES;
    return source.filter(c => c.active && !c.is_deleted);
  }, [storeCityStates]);

  const availableStates = useMemo(() => {
    const set = new Set<string>();
    activeCities.forEach(c => {
      if (c.state.trim()) set.add(c.state.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [activeCities]);

  const filteredCities = useMemo(() => {
    const q = query.trim().toLowerCase();
    return activeCities.filter(item => {
      if (stateFilter !== 'All' && item.state !== stateFilter) return false;
      if (!q) return true;
      return (
        item.city.toLowerCase().includes(q) ||
        item.state.toLowerCase().includes(q) ||
        item.city_id.toLowerCase().includes(q)
      );
    });
  }, [activeCities, query, stateFilter]);

  const handleClose = () => {
    setQuery('');
    setStateFilter('All');
    onClose();
  };

  const handleSelectItem = (item: CityStateMaster) => {
    setQuery('');
    setStateFilter('All');
    onSelect(item);
    onClose();
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      statusBarTranslucent
      onRequestClose={handleClose}
    >
      <KeyboardAvoidingView behavior="padding" style={styles.overlay}>
        <View
          style={[
            styles.sheet,
            { paddingBottom: Math.max(insets.bottom, 16) + 8 },
          ]}
        >
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.titleRow}>
              <View style={styles.iconBadge}>
                <MaterialCommunityIcons
                  name="map-marker-radius"
                  size={18}
                  color={Colors.brandBlue}
                />
              </View>
              <View>
                <Text style={styles.title}>{title}</Text>
                <Text style={styles.subtitle}>
                  State auto-populates from City-State Master
                </Text>
              </View>
            </View>
            <TouchableOpacity onPress={handleClose} style={styles.closeBtn}>
              <Ionicons name="close" size={22} color={Colors.textSecondary} />
            </TouchableOpacity>
          </View>

          {/* Search Bar */}
          <View style={styles.searchWrap}>
            <Ionicons name="search" size={16} color={Colors.textMuted} />
            <TextInput
              style={styles.searchInput}
              placeholder="Search city or state..."
              placeholderTextColor={Colors.textMuted}
              value={query}
              onChangeText={setQuery}
              autoCorrect={false}
            />
            {query.length > 0 && (
              <TouchableOpacity onPress={() => setQuery('')}>
                <Ionicons
                  name="close-circle"
                  size={17}
                  color={Colors.textMuted}
                />
              </TouchableOpacity>
            )}
          </View>

          {/* State Filter Chips */}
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
                  style={[styles.stateChip, active && styles.stateChipActive]}
                  onPress={() => setStateFilter(st)}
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

          {/* City List */}
          <FlatList
            data={filteredCities}
            keyExtractor={item => item.city_id}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            style={styles.list}
            ListEmptyComponent={
              <View style={styles.emptyBox}>
                <MaterialCommunityIcons
                  name="map-search-outline"
                  size={34}
                  color={Colors.textMuted}
                />
                <Text style={styles.emptyTitle}>No matching city found</Text>
                <Text style={styles.emptySub}>
                  Add new cities anytime in Masters → City & State.
                </Text>
              </View>
            }
            renderItem={({ item }) => {
              const isSelected =
                selectedCity.trim().toLowerCase() ===
                item.city.trim().toLowerCase();
              return (
                <TouchableOpacity
                  style={[styles.row, isSelected && styles.rowSelected]}
                  onPress={() => handleSelectItem(item)}
                  activeOpacity={0.75}
                >
                  <View style={styles.rowLeft}>
                    <Ionicons
                      name={isSelected ? 'location' : 'location-outline'}
                      size={17}
                      color={isSelected ? Colors.brandBlue : Colors.textMuted}
                    />
                    <View style={{ flex: 1 }}>
                      <Text
                        style={[
                          styles.cityName,
                          isSelected && styles.cityNameSelected,
                        ]}
                      >
                        {item.city}
                      </Text>
                      <Text style={styles.stateSub}>{item.state}</Text>
                    </View>
                  </View>

                  <View style={styles.rowRight}>
                    <View
                      style={[
                        styles.statePill,
                        isSelected && styles.statePillSelected,
                      ]}
                    >
                      <Text
                        style={[
                          styles.statePillText,
                          isSelected && styles.statePillTextSelected,
                        ]}
                        numberOfLines={1}
                      >
                        {item.state}
                      </Text>
                    </View>
                    {isSelected && (
                      <Ionicons
                        name="checkmark-circle"
                        size={19}
                        color={Colors.brandBlue}
                      />
                    )}
                  </View>
                </TouchableOpacity>
              );
            }}
          />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: Colors.surface,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingHorizontal: 16,
    paddingTop: 16,
    height: '82%',
    maxHeight: '88%',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  iconBadge: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: Colors.brandBlueLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  subtitle: {
    fontSize: 11,
    color: Colors.textSecondary,
    marginTop: 1,
  },
  closeBtn: {
    padding: 4,
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 42,
    marginBottom: 10,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: Colors.textPrimary,
  },
  stateFilterScroll: {
    flexGrow: 0,
    flexShrink: 0,
    minHeight: 42,
    marginBottom: 12,
  },
  stateFilterContent: {
    gap: 8,
    alignItems: 'center',
    paddingRight: 10,
    paddingVertical: 2,
  },
  stateChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: Colors.surfaceMuted,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  stateChipActive: {
    backgroundColor: Colors.navyDeep,
    borderColor: Colors.navyDeep,
  },
  stateChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  stateChipTextActive: {
    color: Colors.white,
  },
  list: {
    flex: 1,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 58,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    backgroundColor: Colors.surface,
    marginBottom: 8,
    gap: 10,
  },
  rowSelected: {
    backgroundColor: Colors.brandBlueLight,
    borderColor: Colors.brandBlue,
  },
  rowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    flex: 1,
  },
  cityName: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  cityNameSelected: {
    color: Colors.brandBlueDark,
  },
  stateSub: {
    fontSize: 11,
    color: Colors.textSecondary,
    marginTop: 1,
  },
  rowRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    maxWidth: '46%',
  },
  statePill: {
    backgroundColor: Colors.surfaceMuted,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  statePillSelected: {
    backgroundColor: Colors.surface,
  },
  statePillText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  statePillTextSelected: {
    color: Colors.brandBlueDark,
  },
  emptyBox: {
    alignItems: 'center',
    paddingVertical: 32,
    paddingHorizontal: 16,
  },
  emptyTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginTop: 8,
  },
  emptySub: {
    fontSize: 12,
    color: Colors.textMuted,
    textAlign: 'center',
    marginTop: 4,
  },
});
