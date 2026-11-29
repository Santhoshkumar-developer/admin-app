import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  KeyboardAvoidingView,
} from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { AppHeader } from '../../../src/components/AppHeader';
import { AccordionCard } from '../../../src/components/AccordionCard';
import { useAdminStore } from '../../../src/store/adminStore';
import { Colors, Shadows } from '../../../src/theme/colors';
import { OrderModification } from '../../../src/types/models';

type ModCategory = 'Items' | 'Locations' | 'AddOns' | 'ShiftingTime';

/**
 * Admin Inline Order Modification Editor (ModificationEntries & OrderModifications)
 */
export default function AdminOrderModificationScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const getModificationById = useAdminStore(state => state.getModificationById);
  const saveOrderModification = useAdminStore(
    state => state.saveOrderModification
  );
  const canManageOrders = useAdminStore(state => state.canManageOrders);

  const bookingId = Array.isArray(id) ? id[0] : id || 'PNM089254990';
  const initialMod = getModificationById(bookingId);

  const [modDraft, setModDraft] = useState<OrderModification>(initialMod);
  const [activeCategory, setActiveCategory] = useState<ModCategory>('Items');
  const [fieldTitle, setFieldTitle] = useState('');
  const [prevVal, setPrevVal] = useState('');
  const [updatedVal, setUpdatedVal] = useState('');
  const [badgeStatus, setBadgeStatus] = useState('Added (+1)');
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const persistUpdate = async (next: OrderModification, message: string) => {
    setModDraft(next);
    await saveOrderModification(bookingId, next);
    setSavedNotice(message);
    setTimeout(() => setSavedNotice(null), 3000);
  };

  const handleAddEntry = async () => {
    if (!fieldTitle.trim()) return;

    const next: OrderModification = {
      booking_id: bookingId,
      items: [...modDraft.items],
      locations: [...modDraft.locations],
      addons: [...modDraft.addons],
      shiftingTime: [...modDraft.shiftingTime],
    };

    if (activeCategory === 'Items') {
      next.items.push({
        item: fieldTitle.trim(),
        previousQty: Number(prevVal) || 0,
        updatedQty: Number(updatedVal) || 1,
        changeType: badgeStatus.trim() || 'Added (+1)',
      });
    } else if (activeCategory === 'Locations') {
      next.locations.push({
        field: fieldTitle.trim(),
        previous: prevVal.trim() || 'Original Location',
        updated: updatedVal.trim() || 'Updated Location',
      });
    } else if (activeCategory === 'AddOns') {
      next.addons.push({
        name: fieldTitle.trim(),
        previous: prevVal.trim() || 'Not Included',
        updated: updatedVal.trim() || 'Included (+₹450)',
        status: badgeStatus.trim() || 'Added',
      });
    } else {
      next.shiftingTime.push({
        field: fieldTitle.trim(),
        previous: prevVal.trim() || '08:00 am - 09:00 am',
        updated: updatedVal.trim() || '10:00 am - 11:00 am',
      });
    }

    setFieldTitle('');
    setPrevVal('');
    setUpdatedVal('');
    await persistUpdate(
      next,
      `Added ${activeCategory} modification entry for ${bookingId}`
    );
  };

  const handleRemoveEntry = async (category: ModCategory, index: number) => {
    const next: OrderModification = {
      booking_id: bookingId,
      items: [...modDraft.items],
      locations: [...modDraft.locations],
      addons: [...modDraft.addons],
      shiftingTime: [...modDraft.shiftingTime],
    };

    if (category === 'Items') next.items.splice(index, 1);
    if (category === 'Locations') next.locations.splice(index, 1);
    if (category === 'AddOns') next.addons.splice(index, 1);
    if (category === 'ShiftingTime') next.shiftingTime.splice(index, 1);

    await persistUpdate(next, `Removed ${category} entry from ${bookingId}`);
  };

  return (
    <KeyboardAvoidingView style={styles.screen} behavior="padding">
      <AppHeader
        title="Order Modifications"
        subtitle={`Revision Editor • Booking ${bookingId}`}
        showBack
      />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        {savedNotice && (
          <View style={styles.savedBanner}>
            <Ionicons
              name="checkmark-circle"
              size={18}
              color={Colors.emeraldDark}
            />
            <Text style={styles.savedBannerText}>{savedNotice}</Text>
          </View>
        )}

        {/* Inline Add Revision Entry Card */}
        {canManageOrders() && (
          <View style={styles.editorCard}>
            <Text style={styles.editorTitle}>
              + Add Modification Entry (AppSheet Sync)
            </Text>
            <Text style={styles.editorSubtitle}>
              Entries added here compile into OrderModifications JSON for the
              Partner App
            </Text>

            <View style={styles.catTabsRow}>
              {(
                ['Items', 'Locations', 'AddOns', 'ShiftingTime'] as ModCategory[]
              ).map(cat => (
                <TouchableOpacity
                  key={cat}
                  style={[
                    styles.catTab,
                    activeCategory === cat && styles.catTabActive,
                  ]}
                  onPress={() => setActiveCategory(cat)}
                >
                  <Text
                    style={[
                      styles.catTabText,
                      activeCategory === cat && styles.catTabTextActive,
                    ]}
                  >
                    {cat}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.inputLabel}>
              {activeCategory === 'Items'
                ? 'HOUSEHOLD ITEM NAME'
                : activeCategory === 'AddOns'
                ? 'ADD-ON SERVICE NAME'
                : 'FIELD / SLOT LABEL'}
            </Text>
            <TextInput
              style={styles.input}
              value={fieldTitle}
              onChangeText={setFieldTitle}
              placeholder={
                activeCategory === 'Items'
                  ? 'e.g. 3-Seater Fabric Sofa'
                  : activeCategory === 'Locations'
                  ? 'e.g. Drop Floor & Lift Access'
                  : activeCategory === 'AddOns'
                  ? 'e.g. Multi-layer Bubble Wrap'
                  : 'e.g. Reporting Time Slot'
              }
              placeholderTextColor={Colors.textMuted}
            />

            <View style={styles.twoColRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.inputLabel}>
                  {activeCategory === 'Items' ? 'PREVIOUS QTY' : 'PREVIOUS VALUE'}
                </Text>
                <TextInput
                  style={styles.input}
                  value={prevVal}
                  onChangeText={setPrevVal}
                  placeholder={activeCategory === 'Items' ? '1' : 'Before'}
                  placeholderTextColor={Colors.textMuted}
                  keyboardType={
                    activeCategory === 'Items' ? 'numeric' : 'default'
                  }
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.inputLabel}>
                  {activeCategory === 'Items' ? 'UPDATED QTY' : 'UPDATED VALUE'}
                </Text>
                <TextInput
                  style={styles.input}
                  value={updatedVal}
                  onChangeText={setUpdatedVal}
                  placeholder={activeCategory === 'Items' ? '2' : 'After'}
                  placeholderTextColor={Colors.textMuted}
                  keyboardType={
                    activeCategory === 'Items' ? 'numeric' : 'default'
                  }
                />
              </View>
            </View>

            {(activeCategory === 'Items' || activeCategory === 'AddOns') && (
              <>
                <Text style={styles.inputLabel}>CHANGE BADGE / STATUS</Text>
                <TextInput
                  style={styles.input}
                  value={badgeStatus}
                  onChangeText={setBadgeStatus}
                  placeholder="Added (+1), Modified, Upgraded..."
                  placeholderTextColor={Colors.textMuted}
                />
              </>
            )}

            <TouchableOpacity
              style={styles.addEntryBtn}
              onPress={handleAddEntry}
              activeOpacity={0.85}
            >
              <Ionicons name="add-circle" size={18} color={Colors.white} />
              <Text style={styles.addEntryBtnText}>
                Add to {activeCategory} Revisions
              </Text>
            </TouchableOpacity>
          </View>
        )}

        {/* 1. Items Accordion */}
        <AccordionCard
          title="Items"
          subtitle="Household inventory & quantity revisions"
          badgeCount={modDraft.items.length}
          iconName="sofa-single-outline"
          iconColor={Colors.brandBlue}
          iconBg={Colors.brandBlueLight}
          defaultExpanded
        >
          {modDraft.items.map((entry, idx) => (
            <View key={idx} style={styles.diffRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.diffItemTitle}>{entry.item}</Text>
                <Text style={styles.diffComparisonText}>
                  Previous Qty: {entry.previousQty} →{' '}
                  <Text style={styles.updatedHighlight}>
                    Updated Qty: {entry.updatedQty}
                  </Text>
                </Text>
              </View>
              <View style={styles.changePill}>
                <Text style={styles.changePillText}>{entry.changeType}</Text>
              </View>
              {canManageOrders() && (
                <TouchableOpacity
                  onPress={() => handleRemoveEntry('Items', idx)}
                  style={styles.deleteBtn}
                >
                  <Ionicons
                    name="trash-outline"
                    size={16}
                    color={Colors.roseDark}
                  />
                </TouchableOpacity>
              )}
            </View>
          ))}
        </AccordionCard>

        {/* 2. Locations Accordion */}
        <AccordionCard
          title="Locations"
          subtitle="Pickup/drop address, floor & lift revisions"
          badgeCount={modDraft.locations.length}
          iconName="map-marker-radius-outline"
          iconColor={Colors.emeraldDark}
          iconBg={Colors.emeraldLight}
          defaultExpanded
        >
          {modDraft.locations.map((loc, idx) => (
            <View key={idx} style={styles.diffBlock}>
              <View style={styles.diffBlockHeader}>
                <Text style={styles.diffItemTitle}>{loc.field}</Text>
                {canManageOrders() && (
                  <TouchableOpacity
                    onPress={() => handleRemoveEntry('Locations', idx)}
                  >
                    <Ionicons
                      name="trash-outline"
                      size={16}
                      color={Colors.roseDark}
                    />
                  </TouchableOpacity>
                )}
              </View>
              <View style={styles.beforeAfterBox}>
                <Text style={styles.beforeText}>Before: {loc.previous}</Text>
                <Text style={styles.afterText}>After: {loc.updated}</Text>
              </View>
            </View>
          ))}
        </AccordionCard>

        {/* 3. AddOns Accordion */}
        <AccordionCard
          title="AddOns"
          subtitle="Packing materials, bubble wrap & carpentry"
          badgeCount={modDraft.addons.length}
          iconName="package-up"
          iconColor={Colors.amberDark}
          iconBg={Colors.amberLight}
        >
          {modDraft.addons.map((addon, idx) => (
            <View key={idx} style={styles.diffRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.diffItemTitle}>{addon.name}</Text>
                <Text style={styles.diffComparisonText}>
                  {addon.previous} →{' '}
                  <Text style={styles.updatedHighlight}>{addon.updated}</Text>
                </Text>
              </View>
              <View style={styles.changePill}>
                <Text style={styles.changePillText}>{addon.status}</Text>
              </View>
              {canManageOrders() && (
                <TouchableOpacity
                  onPress={() => handleRemoveEntry('AddOns', idx)}
                  style={styles.deleteBtn}
                >
                  <Ionicons
                    name="trash-outline"
                    size={16}
                    color={Colors.roseDark}
                  />
                </TouchableOpacity>
              )}
            </View>
          ))}
        </AccordionCard>

        {/* 4. ShiftingTime Accordion */}
        <AccordionCard
          title="ShiftingTime"
          subtitle="Scheduled reporting slot & date changes"
          badgeCount={modDraft.shiftingTime.length}
          iconName="clock-time-four-outline"
          iconColor={Colors.indigoAccent}
          iconBg="#EEF2FF"
        >
          {modDraft.shiftingTime.map((slot, idx) => (
            <View key={idx} style={styles.diffBlock}>
              <View style={styles.diffBlockHeader}>
                <Text style={styles.diffItemTitle}>{slot.field}</Text>
                {canManageOrders() && (
                  <TouchableOpacity
                    onPress={() => handleRemoveEntry('ShiftingTime', idx)}
                  >
                    <Ionicons
                      name="trash-outline"
                      size={16}
                      color={Colors.roseDark}
                    />
                  </TouchableOpacity>
                )}
              </View>
              <View style={styles.beforeAfterBox}>
                <Text style={styles.beforeText}>Original: {slot.previous}</Text>
                <Text style={styles.afterText}>Updated: {slot.updated}</Text>
              </View>
            </View>
          ))}
        </AccordionCard>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  scrollContent: {
    padding: 18,
    paddingBottom: 38,
  },
  savedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.emeraldLight,
    borderWidth: 1,
    borderColor: Colors.emerald,
    padding: 12,
    borderRadius: 14,
    marginBottom: 14,
  },
  savedBannerText: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.emeraldDark,
    flex: 1,
  },
  editorCard: {
    backgroundColor: Colors.surface,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 18,
    ...Shadows.card,
  },
  editorTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  editorSubtitle: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 2,
    marginBottom: 12,
  },
  catTabsRow: {
    flexDirection: 'row',
    backgroundColor: Colors.surfaceMuted,
    padding: 4,
    borderRadius: 12,
    marginBottom: 12,
    gap: 4,
  },
  catTab: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 9,
    alignItems: 'center',
  },
  catTabActive: {
    backgroundColor: Colors.brandBlue,
  },
  catTabText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  catTabTextActive: {
    color: Colors.white,
    fontWeight: '800',
  },
  inputLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: Colors.textSecondary,
    letterSpacing: 0.5,
    marginBottom: 5,
  },
  input: {
    backgroundColor: Colors.surfaceMuted,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginBottom: 10,
  },
  twoColRow: {
    flexDirection: 'row',
    gap: 10,
  },
  addEntryBtn: {
    backgroundColor: Colors.navyDeep,
    borderRadius: 12,
    paddingVertical: 13,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 4,
  },
  addEntryBtnText: {
    color: Colors.white,
    fontSize: 13,
    fontWeight: '800',
  },
  diffRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.surface,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 8,
    gap: 10,
  },
  diffBlock: {
    backgroundColor: Colors.surface,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 8,
  },
  diffBlockHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  diffItemTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  diffComparisonText: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 3,
  },
  updatedHighlight: {
    fontWeight: '800',
    color: Colors.brandBlue,
  },
  changePill: {
    backgroundColor: Colors.brandBlueLight,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  changePillText: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.brandBlue,
  },
  deleteBtn: {
    padding: 4,
  },
  beforeAfterBox: {
    marginTop: 6,
    gap: 4,
  },
  beforeText: {
    fontSize: 12,
    color: Colors.textMuted,
  },
  afterText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.emeraldDark,
  },
});
