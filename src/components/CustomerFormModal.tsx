import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Modal,
  Alert,
  KeyboardAvoidingView,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { CityPickerModal } from './CityPickerModal';
import { LoadingDots } from './LoadingDots';
import { useAdminStore } from '../store/adminStore';
import { Colors } from '../theme/colors';
import { CustomerMaster, CustomerType } from '../types/models';

const CUSTOMER_TYPES: CustomerType[] = [
  'Individual',
  'Corporate',
  'Broker',
  'Relocation Partner',
];

export interface CustomerFormModalProps {
  visible: boolean;
  editingCustomer?: CustomerMaster | null;
  initialMobile?: string;
  onClose: () => void;
  onSaved?: (customer: CustomerMaster) => void;
}

/**
 * Shared Customer Master Creation / Edit Modal Popup
 * Used identically in Masters screen and Create New Order screen.
 */
export const CustomerFormModal: React.FC<CustomerFormModalProps> = ({
  visible,
  editingCustomer = null,
  initialMobile = '',
  onClose,
  onSaved,
}) => {
  const insets = useSafeAreaInsets();
  const createCustomer = useAdminStore(s => s.createCustomer);
  const updateCustomer = useAdminStore(s => s.updateCustomer);

  const [cityPickerVisible, setCityPickerVisible] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const [cName, setCName] = useState('');
  const [cMobile, setCMobile] = useState('');
  const [cEmail, setCEmail] = useState('');
  const [cType, setCType] = useState<CustomerType>('Individual');
  const [cCompany, setCCompany] = useState('');
  const [cGst, setCGst] = useState('');
  const [cAddress, setCAddress] = useState('');
  const [cCity, setCCity] = useState('Coimbatore');
  const [cState, setCState] = useState('Tamil Nadu');
  const [cPincode, setCPincode] = useState('');
  const [cNotes, setCNotes] = useState('');

  useEffect(() => {
    if (!visible) return;
    if (editingCustomer) {
      setCName(editingCustomer.name);
      setCMobile(editingCustomer.mobile);
      setCEmail(editingCustomer.email || '');
      setCType(editingCustomer.customer_type);
      setCCompany(editingCustomer.company_name || '');
      setCGst(editingCustomer.gst_number || '');
      setCAddress(editingCustomer.address);
      setCCity(editingCustomer.city);
      setCState(editingCustomer.state || '');
      setCPincode(editingCustomer.pincode || '');
      setCNotes(editingCustomer.notes || '');
    } else {
      setCName('');
      setCMobile(initialMobile.replace(/\D/g, '').slice(-10));
      setCEmail('');
      setCType('Individual');
      setCCompany('');
      setCGst('');
      setCAddress('');
      setCCity('Coimbatore');
      setCState('Tamil Nadu');
      setCPincode('');
      setCNotes('');
    }
  }, [visible, editingCustomer, initialMobile]);

  const handleSave = async () => {
    if (isSaving) return;
    if (!cName.trim()) {
      Alert.alert('Required', 'Please enter customer name.');
      return;
    }
    const cleanMobile = cMobile.replace(/\D/g, '');
    if (cleanMobile.length < 10) {
      Alert.alert('Required', 'Please enter a valid 10-digit mobile number.');
      return;
    }
    if (!cAddress.trim() || !cCity.trim()) {
      Alert.alert('Required', 'Please enter address and city.');
      return;
    }

    setIsSaving(true);
    try {
      const payload = {
        name: cName.trim(),
        mobile: cleanMobile,
        email: cEmail.trim() || undefined,
        customer_type: cType,
        company_name: cCompany.trim() || undefined,
        gst_number: cGst.trim().toUpperCase() || undefined,
        address: cAddress.trim(),
        city: cCity.trim(),
        state: cState.trim() || undefined,
        pincode: cPincode.trim() || undefined,
        notes: cNotes.trim() || undefined,
      };

      if (editingCustomer) {
        await updateCustomer(editingCustomer.customer_id, payload);
        onClose();
        onSaved?.({ ...editingCustomer, ...payload });
      } else {
        const created = await createCustomer(payload);
        onClose();
        onSaved?.(created);
      }
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Failed to save customer.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <>
      <Modal
        visible={visible}
        animationType="slide"
        transparent
        statusBarTranslucent
        onRequestClose={onClose}
      >
        <KeyboardAvoidingView behavior="padding" style={styles.modalOverlay}>
          <View
            style={[
              styles.modalCard,
              { paddingBottom: Math.max(insets.bottom, 20) + 12 },
            ]}
          >
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {editingCustomer ? 'Edit Customer' : 'New Customer'}
              </Text>
              <TouchableOpacity onPress={onClose} hitSlop={8}>
                <Ionicons name="close" size={22} color={Colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              <Text style={styles.fieldLabel}>Customer Type</Text>
              <View style={styles.chipWrap}>
                {CUSTOMER_TYPES.map(t => (
                  <TouchableOpacity
                    key={t}
                    style={[
                      styles.modalChip,
                      cType === t && styles.modalChipActive,
                    ]}
                    onPress={() => setCType(t)}
                  >
                    <Text
                      style={[
                        styles.modalChipText,
                        cType === t && styles.modalChipTextActive,
                      ]}
                    >
                      {t}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.fieldLabel}>Full Name *</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. Ramesh Kumar"
                placeholderTextColor={Colors.textMuted}
                value={cName}
                onChangeText={setCName}
              />

              <Text style={styles.fieldLabel}>Mobile Number (10 digits) *</Text>
              <TextInput
                style={styles.input}
                placeholder="9876543210"
                placeholderTextColor={Colors.textMuted}
                keyboardType="phone-pad"
                maxLength={12}
                value={cMobile}
                onChangeText={setCMobile}
              />

              <Text style={styles.fieldLabel}>Email</Text>
              <TextInput
                style={styles.input}
                placeholder="customer@example.com"
                placeholderTextColor={Colors.textMuted}
                keyboardType="email-address"
                autoCapitalize="none"
                value={cEmail}
                onChangeText={setCEmail}
              />

              {(cType === 'Corporate' ||
                cType === 'Broker' ||
                cType === 'Relocation Partner') && (
                <>
                  <Text style={styles.fieldLabel}>Company Name</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="e.g. Kovai Tech Solutions Pvt Ltd"
                    placeholderTextColor={Colors.textMuted}
                    value={cCompany}
                    onChangeText={setCCompany}
                  />

                  <Text style={styles.fieldLabel}>GSTIN</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="33AAACK1234F1Z5"
                    placeholderTextColor={Colors.textMuted}
                    autoCapitalize="characters"
                    value={cGst}
                    onChangeText={setCGst}
                  />
                </>
              )}

              <Text style={styles.fieldLabel}>Address *</Text>
              <TextInput
                style={styles.input}
                placeholder="Street, Area, Landmark"
                placeholderTextColor={Colors.textMuted}
                value={cAddress}
                onChangeText={setCAddress}
              />

              <View style={styles.row2}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>City *</Text>
                  <TouchableOpacity
                    style={[styles.input, styles.pickerTrigger]}
                    onPress={() => setCityPickerVisible(true)}
                    activeOpacity={0.8}
                  >
                    <Text
                      style={
                        cCity
                          ? styles.pickerValueText
                          : styles.pickerPlaceholderText
                      }
                      numberOfLines={1}
                    >
                      {cCity || 'Select City'}
                    </Text>
                    <Ionicons
                      name="chevron-down"
                      size={16}
                      color={Colors.textSecondary}
                    />
                  </TouchableOpacity>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>Pincode</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="641002"
                    placeholderTextColor={Colors.textMuted}
                    keyboardType="number-pad"
                    maxLength={6}
                    value={cPincode}
                    onChangeText={setCPincode}
                  />
                </View>
              </View>

              <Text style={styles.fieldLabel}>State (Auto-populated)</Text>
              <TextInput
                style={[styles.input, styles.autoFilledInput]}
                placeholder="Auto-populated on city select"
                placeholderTextColor={Colors.textMuted}
                value={cState}
                onChangeText={setCState}
              />

              <Text style={styles.fieldLabel}>Notes</Text>
              <TextInput
                style={[styles.input, { height: 70, textAlignVertical: 'top' }]}
                placeholder="Billing terms, pickup preferences..."
                placeholderTextColor={Colors.textMuted}
                multiline
                value={cNotes}
                onChangeText={setCNotes}
              />

              <TouchableOpacity
                style={[styles.saveBtn, isSaving && { opacity: 0.75 }]}
                onPress={handleSave}
                disabled={isSaving}
                activeOpacity={0.85}
              >
                {isSaving ? (
                  <LoadingDots color="#FFFFFF" />
                ) : (
                  <Text style={styles.saveBtnText}>
                    {editingCustomer ? 'Update Customer' : 'Save Customer'}
                  </Text>
                )}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <CityPickerModal
        visible={cityPickerVisible}
        selectedCity={cCity}
        title="Select Customer City"
        onSelect={item => {
          setCCity(item.city);
          setCState(item.state);
        }}
        onClose={() => setCityPickerVisible(false)}
      />
    </>
  );
};

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: Colors.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 18,
    maxHeight: '88%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textSecondary,
    marginBottom: 6,
    marginTop: 10,
  },
  input: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: Colors.textPrimary,
    backgroundColor: Colors.background,
  },
  pickerTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  pickerValueText: {
    fontSize: 14,
    color: Colors.textPrimary,
    fontWeight: '600',
    flex: 1,
  },
  pickerPlaceholderText: {
    fontSize: 14,
    color: Colors.textMuted,
    flex: 1,
  },
  autoFilledInput: {
    backgroundColor: Colors.surfaceMuted,
  },
  row2: {
    flexDirection: 'row',
    gap: 10,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  modalChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.background,
  },
  modalChipActive: {
    backgroundColor: Colors.brandBlue,
    borderColor: Colors.brandBlue,
  },
  modalChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  modalChipTextActive: {
    color: Colors.white,
  },
  saveBtn: {
    backgroundColor: Colors.brandBlue,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 18,
    marginBottom: 12,
  },
  saveBtnText: {
    color: Colors.white,
    fontSize: 15,
    fontWeight: '800',
  },
});
