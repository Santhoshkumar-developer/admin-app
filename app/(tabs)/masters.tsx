import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Modal,
  Alert,
  KeyboardAvoidingView,
  Platform,
  StatusBar as RNStatusBar,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { CompanyLogo } from '../../src/components/CompanyLogo';
import { LoadingDots } from '../../src/components/LoadingDots';
import { useAdminStore } from '../../src/store/adminStore';
import { Colors, Shadows } from '../../src/theme/colors';
import {
  CustomerMaster,
  CustomerType,
  InventoryItem,
  VehicleMaster,
} from '../../src/types/models';

type MasterTab = 'customers' | 'inventory' | 'vehicles';

const CUSTOMER_TYPES: CustomerType[] = [
  'Individual',
  'Corporate',
  'Broker',
  'Relocation Partner',
];

export default function MastersScreen() {
  const insets = useSafeAreaInsets();
  const topInset = Math.max(
    insets.top,
    Platform.OS === 'android' ? RNStatusBar.currentHeight || 32 : 44
  );

  const currentAdmin = useAdminStore(s => s.currentAdmin);
  const customers = useAdminStore(s => s.customers);
  const inventory = useAdminStore(s => s.inventory);
  const vehicles = useAdminStore(s => s.vehicles);
  const orders = useAdminStore(s => s.orders);

  const createCustomer = useAdminStore(s => s.createCustomer);
  const updateCustomer = useAdminStore(s => s.updateCustomer);
  const toggleCustomerActive = useAdminStore(s => s.toggleCustomerActive);
  const deleteCustomer = useAdminStore(s => s.deleteCustomer);

  const createInventoryItem = useAdminStore(s => s.createInventoryItem);
  const updateInventoryItem = useAdminStore(s => s.updateInventoryItem);
  const toggleInventoryActive = useAdminStore(s => s.toggleInventoryActive);
  const deleteInventoryItem = useAdminStore(s => s.deleteInventoryItem);

  const createVehicle = useAdminStore(s => s.createVehicle);
  const updateVehicle = useAdminStore(s => s.updateVehicle);
  const toggleVehicleActive = useAdminStore(s => s.toggleVehicleActive);
  const deleteVehicle = useAdminStore(s => s.deleteVehicle);

  const [activeTab, setActiveTab] = useState<MasterTab>('customers');
  const [searchQuery, setSearchQuery] = useState('');
  const [customerFilter, setCustomerFilter] = useState<string>('All');
  const [inventoryFilter, setInventoryFilter] = useState<string>('All');
  const [vehicleFilter, setVehicleFilter] = useState<string>('All');

  // Customer Modal State
  const [customerModalVisible, setCustomerModalVisible] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<CustomerMaster | null>(null);
  const [cName, setCName] = useState('');
  const [cMobile, setCMobile] = useState('');
  const [cEmail, setCEmail] = useState('');
  const [cType, setCType] = useState<CustomerType>('Individual');
  const [cCompany, setCCompany] = useState('');
  const [cGst, setCGst] = useState('');
  const [cAddress, setCAddress] = useState('');
  const [cCity, setCCity] = useState('');
  const [cState, setCState] = useState('');
  const [cPincode, setCPincode] = useState('');
  const [cNotes, setCNotes] = useState('');

  // Inventory Modal State
  const [inventoryModalVisible, setInventoryModalVisible] = useState(false);
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);
  const [iName, setIName] = useState('');
  const [iVolume, setIVolume] = useState('');

  // Vehicle Modal State
  const [vehicleModalVisible, setVehicleModalVisible] = useState(false);
  const [editingVehicle, setEditingVehicle] = useState<VehicleMaster | null>(
    null
  );
  const [vName, setVName] = useState('');
  const [vCapacity, setVCapacity] = useState('');
  const [vRate, setVRate] = useState('');

  // Linked order count per customer
  const customerOrderCounts = useMemo(() => {
    const map: Record<string, number> = {};
    customers.forEach(c => {
      const cleanMob = c.mobile.replace(/\D/g, '');
      const count = orders.filter(
        o =>
          o.customer_id === c.customer_id ||
          (cleanMob &&
            o.customer_mobile &&
            o.customer_mobile.replace(/\D/g, '').endsWith(cleanMob.slice(-10))) ||
          (o.customer_name &&
            o.customer_name.trim().toLowerCase() === c.name.trim().toLowerCase())
      ).length;
      map[c.customer_id] = count;
    });
    return map;
  }, [customers, orders]);

  // Filtered Customers
  const filteredCustomers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return customers.filter(c => {
      if (customerFilter === 'Active' && !c.active) return false;
      if (customerFilter === 'Inactive' && c.active) return false;
      if (
        CUSTOMER_TYPES.includes(customerFilter as CustomerType) &&
        c.customer_type !== customerFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.mobile.toLowerCase().includes(q) ||
        c.customer_id.toLowerCase().includes(q) ||
        (c.company_name || '').toLowerCase().includes(q) ||
        (c.gst_number || '').toLowerCase().includes(q) ||
        c.city.toLowerCase().includes(q)
      );
    });
  }, [customers, searchQuery, customerFilter]);

  // Filtered Inventory
  const filteredInventory = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return inventory.filter(item => {
      if (inventoryFilter === 'Active' && !item.active) return false;
      if (inventoryFilter === 'Inactive' && item.active) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.item_id.toLowerCase().includes(q) ||
        String(item.volume_cft).includes(q)
      );
    });
  }, [inventory, searchQuery, inventoryFilter]);

  // Summary Stats
  const customerStats = useMemo(() => {
    const active = customers.filter(c => c.active).length;
    const b2b = customers.filter(
      c => c.customer_type === 'Corporate' || c.customer_type === 'Broker'
    ).length;
    return { total: customers.length, active, b2b };
  }, [customers]);

  const inventoryStats = useMemo(() => {
    const active = inventory.filter(i => i.active).length;
    const totalVolume = inventory.reduce((sum, i) => sum + i.volume_cft, 0);
    return { total: inventory.length, active, totalVolume };
  }, [inventory]);

  // Open Customer Modal
  const openAddCustomer = () => {
    setEditingCustomer(null);
    setCName('');
    setCMobile('');
    setCEmail('');
    setCType('Individual');
    setCCompany('');
    setCGst('');
    setCAddress('');
    setCCity('Coimbatore');
    setCState('Tamil Nadu');
    setCPincode('');
    setCNotes('');
    setCustomerModalVisible(true);
  };

  const openEditCustomer = (c: CustomerMaster) => {
    setEditingCustomer(c);
    setCName(c.name);
    setCMobile(c.mobile);
    setCEmail(c.email || '');
    setCType(c.customer_type);
    setCCompany(c.company_name || '');
    setCGst(c.gst_number || '');
    setCAddress(c.address);
    setCCity(c.city);
    setCState(c.state || '');
    setCPincode(c.pincode || '');
    setCNotes(c.notes || '');
    setCustomerModalVisible(true);
  };

  const [isSavingMaster, setIsSavingMaster] = useState(false);

  const handleSaveCustomer = async () => {
    if (isSavingMaster) return;
    if (!cName.trim()) {
      Alert.alert('Required', 'Please enter customer name.');
      return;
    }
    if (cMobile.replace(/\D/g, '').length < 10) {
      Alert.alert('Required', 'Please enter a valid 10-digit mobile number.');
      return;
    }
    if (!cAddress.trim() || !cCity.trim()) {
      Alert.alert('Required', 'Please enter address and city.');
      return;
    }

    setIsSavingMaster(true);
    try {
      if (editingCustomer) {
        await updateCustomer(editingCustomer.customer_id, {
          name: cName.trim(),
          mobile: cMobile.replace(/\D/g, ''),
          email: cEmail.trim() || undefined,
          customer_type: cType,
          company_name: cCompany.trim() || undefined,
          gst_number: cGst.trim().toUpperCase() || undefined,
          address: cAddress.trim(),
          city: cCity.trim(),
          state: cState.trim() || undefined,
          pincode: cPincode.trim() || undefined,
          notes: cNotes.trim() || undefined,
        });
      } else {
        await createCustomer({
          name: cName.trim(),
          mobile: cMobile.replace(/\D/g, ''),
          email: cEmail.trim() || undefined,
          customer_type: cType,
          company_name: cCompany.trim() || undefined,
          gst_number: cGst.trim().toUpperCase() || undefined,
          address: cAddress.trim(),
          city: cCity.trim(),
          state: cState.trim() || undefined,
          pincode: cPincode.trim() || undefined,
          notes: cNotes.trim() || undefined,
        });
      }
      setCustomerModalVisible(false);
    } finally {
      setIsSavingMaster(false);
    }
  };

  const confirmDeleteCustomer = (c: CustomerMaster) => {
    Alert.alert(
      'Delete Customer',
      `Remove ${c.name} (${c.customer_id}) from Customer Master?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => deleteCustomer(c.customer_id),
        },
      ]
    );
  };

  // Open Inventory Modal
  const openAddInventory = () => {
    setEditingItem(null);
    setIName('');
    setIVolume('');
    setInventoryModalVisible(true);
  };

  const openEditInventory = (item: InventoryItem) => {
    setEditingItem(item);
    setIName(item.name);
    setIVolume(String(item.volume_cft));
    setInventoryModalVisible(true);
  };

  const handleSaveInventory = async () => {
    if (!iName.trim()) {
      Alert.alert('Required', 'Please enter item name.');
      return;
    }
    const vol = Number(iVolume);
    if (!iVolume.trim() || isNaN(vol) || vol < 0) {
      Alert.alert('Required', 'Please enter a valid volume in CFT.');
      return;
    }

    if (isSavingMaster) return;
    setIsSavingMaster(true);
    try {
      if (editingItem) {
        await updateInventoryItem(editingItem.item_id, {
          name: iName.trim(),
          volume_cft: vol,
        });
      } else {
        await createInventoryItem({
          name: iName.trim(),
          volume_cft: vol,
        });
      }
      setInventoryModalVisible(false);
    } finally {
      setIsSavingMaster(false);
    }
  };

  const confirmDeleteInventory = (item: InventoryItem) => {
    Alert.alert(
      'Delete Inventory Item',
      `Remove ${item.name} (${item.item_id}) from Inventory Master?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => deleteInventoryItem(item.item_id),
        },
      ]
    );
  };

  // Filtered Vehicles & Stats
  const filteredVehicles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return vehicles.filter(v => {
      if (vehicleFilter === 'Active' && !v.active) return false;
      if (vehicleFilter === 'Inactive' && v.active) return false;
      if (!q) return true;
      return (
        v.name.toLowerCase().includes(q) ||
        v.vehicle_id.toLowerCase().includes(q) ||
        String(v.capacity_cft).includes(q) ||
        String(v.rate_per_km).includes(q)
      );
    });
  }, [vehicles, searchQuery, vehicleFilter]);

  const vehicleStats = useMemo(() => {
    const active = vehicles.filter(v => v.active).length;
    const avgRate =
      vehicles.length > 0
        ? Math.round(
            vehicles.reduce((sum, v) => sum + (v.rate_per_km || 0), 0) /
              vehicles.length
          )
        : 0;
    return { total: vehicles.length, active, avgRate };
  }, [vehicles]);

  // Open Vehicle Modal
  const openAddVehicle = () => {
    setEditingVehicle(null);
    setVName('');
    setVCapacity('');
    setVRate('');
    setVehicleModalVisible(true);
  };

  const openEditVehicle = (v: VehicleMaster) => {
    setEditingVehicle(v);
    setVName(v.name);
    setVCapacity(String(v.capacity_cft));
    setVRate(String(v.rate_per_km));
    setVehicleModalVisible(true);
  };

  const handleSaveVehicle = async () => {
    if (!vName.trim()) {
      Alert.alert('Required', 'Please enter vehicle name.');
      return;
    }
    const cap = Number(vCapacity);
    if (!vCapacity.trim() || isNaN(cap) || cap < 0) {
      Alert.alert('Required', 'Please enter a valid capacity in CFT.');
      return;
    }
    const rate = Number(vRate);
    if (!vRate.trim() || isNaN(rate) || rate < 0) {
      Alert.alert('Required', 'Please enter a valid rate per km.');
      return;
    }

    if (isSavingMaster) return;
    setIsSavingMaster(true);
    try {
      if (editingVehicle) {
        await updateVehicle(editingVehicle.vehicle_id, {
          name: vName.trim(),
          capacity_cft: cap,
          rate_per_km: rate,
        });
      } else {
        await createVehicle({
          name: vName.trim(),
          capacity_cft: cap,
          rate_per_km: rate,
        });
      }
      setVehicleModalVisible(false);
    } finally {
      setIsSavingMaster(false);
    }
  };

  const confirmDeleteVehicle = (v: VehicleMaster) => {
    Alert.alert(
      'Delete Vehicle',
      `Remove ${v.name} (${v.vehicle_id}) from Vehicle Master?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => deleteVehicle(v.vehicle_id),
        },
      ]
    );
  };

  return (
    <View style={styles.container}>
      <StatusBar style="light" />

      {/* Compact Navy Hero Header (matching Order Dispatch Board) */}
      <View style={[styles.heroHeader, { paddingTop: topInset + 10 }]}>
        <View style={styles.topHeaderRow}>
          <View style={styles.brandRow}>
            <CompanyLogo size={40} elevated />
            <View>
              <Text style={styles.greetingSub}>
                {currentAdmin.name} · {currentAdmin.role}
              </Text>
              <Text style={styles.headerTitle}>Master Data</Text>
            </View>
          </View>

          <TouchableOpacity
            style={styles.addBtn}
            onPress={
              activeTab === 'customers'
                ? openAddCustomer
                : activeTab === 'inventory'
                ? openAddInventory
                : openAddVehicle
            }
            activeOpacity={0.85}
          >
            <Ionicons name="add" size={18} color={Colors.navyDeep} />
            <Text style={styles.addBtnText}>
              {activeTab === 'customers'
                ? 'Customer'
                : activeTab === 'inventory'
                ? 'Item'
                : 'Vehicle'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Compact KPI Strip */}
        {activeTab === 'customers' ? (
          <View style={styles.kpiRow}>
            <View style={styles.kpiItem}>
              <Text style={styles.kpiValue}>{customerStats.total}</Text>
              <Text style={styles.kpiLabel}>Total</Text>
            </View>
            <View style={styles.kpiDivider} />
            <View style={styles.kpiItem}>
              <Text style={[styles.kpiValue, { color: '#34D399' }]}>
                {customerStats.active}
              </Text>
              <Text style={styles.kpiLabel}>Active</Text>
            </View>
            <View style={styles.kpiDivider} />
            <View style={styles.kpiItem}>
              <Text style={[styles.kpiValue, { color: '#60A5FA' }]}>
                {customerStats.b2b}
              </Text>
              <Text style={styles.kpiLabel}>Corporate / B2B</Text>
            </View>
          </View>
        ) : activeTab === 'inventory' ? (
          <View style={styles.kpiRow}>
            <View style={styles.kpiItem}>
              <Text style={styles.kpiValue}>{inventoryStats.total}</Text>
              <Text style={styles.kpiLabel}>Total Items</Text>
            </View>
            <View style={styles.kpiDivider} />
            <View style={styles.kpiItem}>
              <Text style={[styles.kpiValue, { color: '#34D399' }]}>
                {inventoryStats.active}
              </Text>
              <Text style={styles.kpiLabel}>Active</Text>
            </View>
            <View style={styles.kpiDivider} />
            <View style={styles.kpiItem}>
              <Text style={[styles.kpiValue, { color: '#60A5FA' }]}>
                {inventoryStats.totalVolume} CFT
              </Text>
              <Text style={styles.kpiLabel}>Total Volume</Text>
            </View>
          </View>
        ) : (
          <View style={styles.kpiRow}>
            <View style={styles.kpiItem}>
              <Text style={styles.kpiValue}>{vehicleStats.total}</Text>
              <Text style={styles.kpiLabel}>Total Vehicles</Text>
            </View>
            <View style={styles.kpiDivider} />
            <View style={styles.kpiItem}>
              <Text style={[styles.kpiValue, { color: '#34D399' }]}>
                {vehicleStats.active}
              </Text>
              <Text style={styles.kpiLabel}>Active</Text>
            </View>
            <View style={styles.kpiDivider} />
            <View style={styles.kpiItem}>
              <Text style={[styles.kpiValue, { color: '#60A5FA' }]}>
                ₹{vehicleStats.avgRate}
              </Text>
              <Text style={styles.kpiLabel}>Avg Rate/km</Text>
            </View>
          </View>
        )}

        {/* Search Bar */}
        <View style={styles.searchBar}>
          <Ionicons name="search" size={17} color="#94A3B8" />
          <TextInput
            style={styles.searchInput}
            placeholder={
              activeTab === 'customers'
                ? 'Search name, mobile, GST, company, city...'
                : activeTab === 'inventory'
                ? 'Search item name, ID, or volume (CFT)...'
                : 'Search vehicle name, ID, CFT, or rate/km...'
            }
            placeholderTextColor="#94A3B8"
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery('')}>
              <Ionicons name="close-circle" size={17} color="#94A3B8" />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Single Slim Master Category Tabs Row */}
      <View style={styles.statusBar}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.statusTabsScroll}
        >
          <TouchableOpacity
            style={[
              styles.statusChip,
              activeTab === 'customers' && styles.statusChipActive,
            ]}
            onPress={() => {
              setActiveTab('customers');
              setSearchQuery('');
            }}
          >
            <MaterialCommunityIcons
              name="account-group"
              size={14}
              color={
                activeTab === 'customers' ? Colors.white : Colors.textSecondary
              }
            />
            <Text
              style={[
                styles.statusChipText,
                activeTab === 'customers' && styles.statusChipTextActive,
              ]}
            >
              Customers ({customers.length})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.statusChip,
              activeTab === 'inventory' && styles.statusChipActive,
            ]}
            onPress={() => {
              setActiveTab('inventory');
              setSearchQuery('');
            }}
          >
            <MaterialCommunityIcons
              name="package-variant-closed"
              size={14}
              color={
                activeTab === 'inventory' ? Colors.white : Colors.textSecondary
              }
            />
            <Text
              style={[
                styles.statusChipText,
                activeTab === 'inventory' && styles.statusChipTextActive,
              ]}
            >
              Inventory ({inventory.length})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.statusChip,
              activeTab === 'vehicles' && styles.statusChipActive,
            ]}
            onPress={() => {
              setActiveTab('vehicles');
              setSearchQuery('');
            }}
          >
            <MaterialCommunityIcons
              name="truck-outline"
              size={14}
              color={
                activeTab === 'vehicles' ? Colors.white : Colors.textSecondary
              }
            />
            <Text
              style={[
                styles.statusChipText,
                activeTab === 'vehicles' && styles.statusChipTextActive,
              ]}
            >
              Vehicles ({vehicles.length})
            </Text>
          </TouchableOpacity>
        </ScrollView>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >

        {/* Filter Chips */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.filterScroll}
          contentContainerStyle={styles.filterContent}
        >
          {(activeTab === 'customers'
            ? ['All', 'Active', 'Inactive', ...CUSTOMER_TYPES]
            : ['All', 'Active', 'Inactive']
          ).map(chip => {
            const selected =
              activeTab === 'customers'
                ? customerFilter === chip
                : activeTab === 'inventory'
                ? inventoryFilter === chip
                : vehicleFilter === chip;
            return (
              <TouchableOpacity
                key={chip}
                style={[styles.filterChip, selected && styles.filterChipActive]}
                onPress={() =>
                  activeTab === 'customers'
                    ? setCustomerFilter(chip)
                    : activeTab === 'inventory'
                    ? setInventoryFilter(chip)
                    : setVehicleFilter(chip)
                }
              >
                <Text
                  style={[
                    styles.filterChipText,
                    selected && styles.filterChipTextActive,
                  ]}
                >
                  {chip}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* CUSTOMER LIST */}
        {activeTab === 'customers' &&
          (filteredCustomers.length === 0 ? (
            <View style={styles.emptyBox}>
              <MaterialCommunityIcons
                name="account-search-outline"
                size={40}
                color={Colors.textMuted}
              />
              <Text style={styles.emptyTitle}>No customers found</Text>
              <Text style={styles.emptySub}>
                Try adjusting your search or tap "+ Customer" to add one.
              </Text>
            </View>
          ) : (
            filteredCustomers.map(c => {
              const linkedOrders = customerOrderCounts[c.customer_id] || 0;
              return (
                <View key={c.customer_id} style={styles.card}>
                  <View style={styles.cardHeader}>
                    <View style={{ flex: 1 }}>
                      <View style={styles.titleRow}>
                        <Text style={styles.cardTitle}>{c.name}</Text>
                        <Text style={styles.idTag}>{c.customer_id}</Text>
                      </View>
                      {c.company_name ? (
                        <Text style={styles.companyText}>{c.company_name}</Text>
                      ) : null}
                    </View>
                    <View style={styles.badgeCol}>
                      <View
                        style={[
                          styles.statusBadge,
                          {
                            backgroundColor: c.active
                              ? Colors.emeraldLight
                              : Colors.roseLight,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.statusBadgeText,
                            {
                              color: c.active
                                ? Colors.emeraldDark
                                : Colors.roseDark,
                            },
                          ]}
                        >
                          {c.active ? 'Active' : 'Inactive'}
                        </Text>
                      </View>
                    </View>
                  </View>

                  <View style={styles.metaRow}>
                    <View style={styles.typePill}>
                      <Text style={styles.typePillText}>{c.customer_type}</Text>
                    </View>
                    {linkedOrders > 0 && (
                      <View style={styles.ordersPill}>
                        <Text style={styles.ordersPillText}>
                          {linkedOrders} Linked Order{linkedOrders > 1 ? 's' : ''}
                        </Text>
                      </View>
                    )}
                    {c.gst_number ? (
                      <Text style={styles.gstText}>GST: {c.gst_number}</Text>
                    ) : null}
                  </View>

                  <View style={styles.infoBlock}>
                    <View style={styles.infoLine}>
                      <Ionicons
                        name="call-outline"
                        size={14}
                        color={Colors.textSecondary}
                      />
                      <Text style={styles.infoText}>+91 {c.mobile}</Text>
                      {c.email ? (
                        <>
                          <Text style={styles.dot}>•</Text>
                          <Text style={styles.infoText} numberOfLines={1}>
                            {c.email}
                          </Text>
                        </>
                      ) : null}
                    </View>
                    <View style={styles.infoLine}>
                      <Ionicons
                        name="location-outline"
                        size={14}
                        color={Colors.textSecondary}
                      />
                      <Text style={styles.infoText} numberOfLines={2}>
                        {c.address}, {c.city}
                        {c.state ? `, ${c.state}` : ''}
                        {c.pincode ? ` - ${c.pincode}` : ''}
                      </Text>
                    </View>
                    {c.notes ? (
                      <Text style={styles.notesText}>Note: {c.notes}</Text>
                    ) : null}
                  </View>

                  <View style={styles.cardActions}>
                    <TouchableOpacity
                      style={styles.actionBtn}
                      onPress={() => openEditCustomer(c)}
                    >
                      <Ionicons
                        name="create-outline"
                        size={15}
                        color={Colors.brandBlue}
                      />
                      <Text style={styles.actionBtnText}>Edit</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.actionBtn}
                      onPress={() => toggleCustomerActive(c.customer_id)}
                    >
                      <Ionicons
                        name={c.active ? 'pause-circle-outline' : 'play-circle-outline'}
                        size={15}
                        color={Colors.amberDark}
                      />
                      <Text
                        style={[styles.actionBtnText, { color: Colors.amberDark }]}
                      >
                        {c.active ? 'Deactivate' : 'Activate'}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.actionBtn}
                      onPress={() => confirmDeleteCustomer(c)}
                    >
                      <Ionicons
                        name="trash-outline"
                        size={15}
                        color={Colors.roseDark}
                      />
                      <Text
                        style={[styles.actionBtnText, { color: Colors.roseDark }]}
                      >
                        Delete
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              );
            })
          ))}

        {/* INVENTORY LIST */}
        {activeTab === 'inventory' &&
          (filteredInventory.length === 0 ? (
            <View style={styles.emptyBox}>
              <MaterialCommunityIcons
                name="package-variant"
                size={40}
                color={Colors.textMuted}
              />
              <Text style={styles.emptyTitle}>No inventory items found</Text>
              <Text style={styles.emptySub}>
                Try adjusting your search or tap "+ Item" to add a new item.
              </Text>
            </View>
          ) : (
            filteredInventory.map(item => (
              <View key={item.item_id} style={styles.card}>
                <View style={styles.cardHeader}>
                  <View style={{ flex: 1 }}>
                    <View style={styles.titleRow}>
                      <Text style={styles.cardTitle}>{item.name}</Text>
                      <Text style={styles.idTag}>{item.item_id}</Text>
                    </View>
                  </View>
                  <View style={styles.badgeCol}>
                    <View
                      style={[
                        styles.statusBadge,
                        {
                          backgroundColor: item.active
                            ? Colors.emeraldLight
                            : Colors.surfaceMuted,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.statusBadgeText,
                          {
                            color: item.active
                              ? Colors.emeraldDark
                              : Colors.textSecondary,
                          },
                        ]}
                      >
                        {item.active ? 'Active' : 'Inactive'}
                      </Text>
                    </View>
                  </View>
                </View>

                <View style={styles.metaRow}>
                  <View style={styles.ratePill}>
                    <Text style={styles.ratePillText}>
                      Volume: {item.volume_cft} CFT
                    </Text>
                  </View>
                </View>

                <View style={styles.cardActions}>
                  <TouchableOpacity
                    style={styles.actionBtn}
                    onPress={() => openEditInventory(item)}
                  >
                    <Ionicons
                      name="create-outline"
                      size={15}
                      color={Colors.brandBlue}
                    />
                    <Text style={styles.actionBtnText}>Edit</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.actionBtn}
                    onPress={() => toggleInventoryActive(item.item_id)}
                  >
                    <Ionicons
                      name={
                        item.active
                          ? 'pause-circle-outline'
                          : 'play-circle-outline'
                      }
                      size={15}
                      color={Colors.amberDark}
                    />
                    <Text
                      style={[styles.actionBtnText, { color: Colors.amberDark }]}
                    >
                      {item.active ? 'Deactivate' : 'Activate'}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.actionBtn}
                    onPress={() => confirmDeleteInventory(item)}
                  >
                    <Ionicons
                      name="trash-outline"
                      size={15}
                      color={Colors.roseDark}
                    />
                    <Text
                      style={[styles.actionBtnText, { color: Colors.roseDark }]}
                    >
                      Delete
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            ))
          ))}

        {/* VEHICLE MASTER LIST */}
        {activeTab === 'vehicles' &&
          (filteredVehicles.length === 0 ? (
            <View style={styles.emptyBox}>
              <MaterialCommunityIcons
                name="truck-outline"
                size={42}
                color={Colors.textMuted}
              />
              <Text style={styles.emptyTitle}>No Vehicles Found</Text>
              <Text style={styles.emptySub}>
                Add a vehicle type with capacity (CFT) and rate per km.
              </Text>
            </View>
          ) : (
            filteredVehicles.map(v => (
              <View key={v.vehicle_id} style={styles.card}>
                <View style={styles.titleRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cardTitle}>{v.name}</Text>
                    <Text style={styles.emptySub}>{v.vehicle_id}</Text>
                  </View>
                  <View
                    style={[
                      styles.statusBadge,
                      {
                        backgroundColor: v.active
                          ? Colors.emeraldLight
                          : Colors.surfaceMuted,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.statusBadgeText,
                        {
                          color: v.active
                            ? Colors.emeraldDark
                            : Colors.textSecondary,
                        },
                      ]}
                    >
                      {v.active ? 'Active' : 'Inactive'}
                    </Text>
                  </View>
                </View>

                <View style={styles.metaRow}>
                  <View style={styles.ratePill}>
                    <Text style={styles.ratePillText}>
                      Capacity: {v.capacity_cft} CFT
                    </Text>
                  </View>
                  <View style={styles.ratePill}>
                    <Text style={styles.ratePillText}>
                      Rate: ₹{v.rate_per_km}/km
                    </Text>
                  </View>
                </View>

                <View style={styles.cardActions}>
                  <TouchableOpacity
                    style={styles.actionBtn}
                    onPress={() => openEditVehicle(v)}
                  >
                    <Ionicons
                      name="create-outline"
                      size={15}
                      color={Colors.brandBlue}
                    />
                    <Text style={styles.actionBtnText}>Edit</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.actionBtn}
                    onPress={() => toggleVehicleActive(v.vehicle_id)}
                  >
                    <Ionicons
                      name={
                        v.active
                          ? 'pause-circle-outline'
                          : 'play-circle-outline'
                      }
                      size={15}
                      color={Colors.amberDark}
                    />
                    <Text
                      style={[styles.actionBtnText, { color: Colors.amberDark }]}
                    >
                      {v.active ? 'Deactivate' : 'Activate'}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.actionBtn}
                    onPress={() => confirmDeleteVehicle(v)}
                  >
                    <Ionicons
                      name="trash-outline"
                      size={15}
                      color={Colors.roseDark}
                    />
                    <Text
                      style={[styles.actionBtnText, { color: Colors.roseDark }]}
                    >
                      Delete
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            ))
          ))}
      </ScrollView>

      {/* CUSTOMER ADD/EDIT MODAL */}
      <Modal
        visible={customerModalVisible}
        animationType="slide"
        transparent
        statusBarTranslucent
        onRequestClose={() => setCustomerModalVisible(false)}
      >
        <KeyboardAvoidingView
          behavior="padding"
          style={styles.modalOverlay}
        >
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
              <TouchableOpacity onPress={() => setCustomerModalVisible(false)}>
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
                value={cName}
                onChangeText={setCName}
              />

              <Text style={styles.fieldLabel}>Mobile Number (10 digits) *</Text>
              <TextInput
                style={styles.input}
                placeholder="9876543210"
                keyboardType="phone-pad"
                maxLength={12}
                value={cMobile}
                onChangeText={setCMobile}
              />

              <Text style={styles.fieldLabel}>Email</Text>
              <TextInput
                style={styles.input}
                placeholder="customer@example.com"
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
                    value={cCompany}
                    onChangeText={setCCompany}
                  />

                  <Text style={styles.fieldLabel}>GSTIN</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="33AAACK1234F1Z5"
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
                value={cAddress}
                onChangeText={setCAddress}
              />

              <View style={styles.row2}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>City *</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="Coimbatore"
                    value={cCity}
                    onChangeText={setCCity}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>Pincode</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="641002"
                    keyboardType="number-pad"
                    maxLength={6}
                    value={cPincode}
                    onChangeText={setCPincode}
                  />
                </View>
              </View>

              <Text style={styles.fieldLabel}>State</Text>
              <TextInput
                style={styles.input}
                placeholder="Tamil Nadu"
                value={cState}
                onChangeText={setCState}
              />

              <Text style={styles.fieldLabel}>Notes</Text>
              <TextInput
                style={[styles.input, { height: 70, textAlignVertical: 'top' }]}
                placeholder="Billing terms, pickup preferences..."
                multiline
                value={cNotes}
                onChangeText={setCNotes}
              />

              <TouchableOpacity
                style={[styles.saveBtn, isSavingMaster && { opacity: 0.75 }]}
                onPress={handleSaveCustomer}
                disabled={isSavingMaster}
              >
                {isSavingMaster ? (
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

      {/* INVENTORY ADD/EDIT MODAL */}
      <Modal
        visible={inventoryModalVisible}
        animationType="slide"
        transparent
        statusBarTranslucent
        onRequestClose={() => setInventoryModalVisible(false)}
      >
        <KeyboardAvoidingView
          behavior="padding"
          style={styles.modalOverlay}
        >
          <View
            style={[
              styles.modalCard,
              { paddingBottom: Math.max(insets.bottom, 20) + 12 },
            ]}
          >
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {editingItem ? 'Edit Inventory Item' : 'New Inventory Item'}
              </Text>
              <TouchableOpacity onPress={() => setInventoryModalVisible(false)}>
                <Ionicons name="close" size={22} color={Colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              <Text style={styles.fieldLabel}>Item Name *</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. Sofa 3-Seater"
                value={iName}
                onChangeText={setIName}
              />

              <Text style={styles.fieldLabel}>Volume (CFT) *</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. 45"
                keyboardType="decimal-pad"
                value={iVolume}
                onChangeText={setIVolume}
              />

              <TouchableOpacity
                style={[styles.saveBtn, isSavingMaster && { opacity: 0.75 }]}
                onPress={handleSaveInventory}
                disabled={isSavingMaster}
              >
                {isSavingMaster ? (
                  <LoadingDots color="#FFFFFF" />
                ) : (
                  <Text style={styles.saveBtnText}>
                    {editingItem ? 'Update Item' : 'Save Item'}
                  </Text>
                )}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* VEHICLE ADD/EDIT MODAL */}
      <Modal
        visible={vehicleModalVisible}
        animationType="slide"
        transparent
        statusBarTranslucent
        onRequestClose={() => setVehicleModalVisible(false)}
      >
        <KeyboardAvoidingView
          behavior="padding"
          style={styles.modalOverlay}
        >
          <View
            style={[
              styles.modalCard,
              { paddingBottom: Math.max(insets.bottom, 20) + 12 },
            ]}
          >
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {editingVehicle ? 'Edit Vehicle' : 'New Vehicle'}
              </Text>
              <TouchableOpacity onPress={() => setVehicleModalVisible(false)}>
                <Ionicons name="close" size={22} color={Colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              <Text style={styles.fieldLabel}>Vehicle Name *</Text>
              <TextInput
                style={styles.input}
                value={vName}
                onChangeText={setVName}
                placeholder="e.g. 14 Ft Truck, Tata Ace / 1 Ton"
                placeholderTextColor={Colors.textMuted}
              />

              <Text style={styles.fieldLabel}>Capacity (CFT) *</Text>
              <TextInput
                style={styles.input}
                value={vCapacity}
                onChangeText={setVCapacity}
                placeholder="e.g. 550"
                keyboardType="numeric"
                placeholderTextColor={Colors.textMuted}
              />

              <Text style={styles.fieldLabel}>Default Rate per Km (₹) *</Text>
              <TextInput
                style={styles.input}
                value={vRate}
                onChangeText={setVRate}
                placeholder="e.g. 22"
                keyboardType="numeric"
                placeholderTextColor={Colors.textMuted}
              />

              <TouchableOpacity
                style={[styles.saveBtn, isSavingMaster && { opacity: 0.75 }]}
                onPress={handleSaveVehicle}
                disabled={isSavingMaster}
              >
                {isSavingMaster ? (
                  <LoadingDots color="#FFFFFF" />
                ) : (
                  <Text style={styles.saveBtnText}>
                    {editingVehicle ? 'Update Vehicle' : 'Save Vehicle'}
                  </Text>
                )}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  heroHeader: {
    backgroundColor: Colors.navyDeep,
    paddingHorizontal: 16,
    paddingBottom: 14,
    borderBottomLeftRadius: 20,
    borderBottomRightRadius: 20,
  },
  topHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  greetingSub: {
    fontSize: 11,
    color: '#94A3B8',
    fontWeight: '600',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  addBtn: {
    backgroundColor: Colors.amberGold,
    borderRadius: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  addBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.navyDeep,
  },
  kpiRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.navyElevated,
    borderRadius: 12,
    paddingVertical: 9,
    marginBottom: 12,
  },
  kpiItem: {
    flex: 1,
    alignItems: 'center',
  },
  kpiValue: {
    fontSize: 16,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  kpiLabel: {
    fontSize: 10,
    color: '#94A3B8',
    fontWeight: '600',
    marginTop: 1,
  },
  kpiDivider: {
    width: 1,
    height: 22,
    backgroundColor: 'rgba(148, 163, 184, 0.25)',
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.navyElevated,
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 42,
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.2)',
  },
  searchInput: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 13,
  },
  statusBar: {
    backgroundColor: Colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  statusTabsScroll: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 8,
  },
  statusChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 18,
    backgroundColor: Colors.surfaceMuted,
  },
  statusChipActive: {
    backgroundColor: Colors.navyDeep,
  },
  statusChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  statusChipTextActive: {
    color: Colors.white,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 32,
  },
  filterScroll: {
    marginBottom: 14,
  },
  filterContent: {
    gap: 8,
    paddingRight: 16,
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  filterChipActive: {
    backgroundColor: Colors.navyDeep,
    borderColor: Colors.navyDeep,
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  filterChipTextActive: {
    color: Colors.white,
  },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: 14,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    ...Shadows.card,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  idTag: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.brandBlue,
    backgroundColor: Colors.brandBlueLight,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  companyText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textSecondary,
    marginTop: 2,
  },
  skuText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textMuted,
    marginTop: 2,
  },
  badgeCol: {
    alignItems: 'flex-end',
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  statusBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 10,
  },
  typePill: {
    backgroundColor: Colors.indigoLight,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  typePillText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.indigoAccent,
  },
  ordersPill: {
    backgroundColor: Colors.amberLight,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  ordersPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.amberDark,
  },
  ratePill: {
    backgroundColor: Colors.emeraldLight,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  ratePillText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.emeraldDark,
  },
  gstText: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  specText: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  infoBlock: {
    marginTop: 10,
    gap: 5,
  },
  infoLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  infoText: {
    fontSize: 12,
    color: Colors.textSecondary,
    flexShrink: 1,
  },
  dot: {
    color: Colors.textMuted,
  },
  notesText: {
    fontSize: 12,
    color: Colors.textMuted,
    fontStyle: 'italic',
    marginTop: 6,
  },
  stockRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
    padding: 10,
    borderRadius: 10,
    backgroundColor: Colors.surfaceMuted,
  },
  stockLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  stockValue: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.textPrimary,
    marginTop: 2,
  },
  reorderSub: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.textMuted,
  },
  stockControls: {
    flexDirection: 'row',
    gap: 6,
  },
  qtyBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  qtyBtnPlus: {
    borderColor: Colors.brandBlueSoft,
    backgroundColor: Colors.brandBlueLight,
  },
  qtyBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  cardActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 14,
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: Colors.borderSubtle,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  actionBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.brandBlue,
  },
  emptyBox: {
    alignItems: 'center',
    paddingVertical: 40,
    paddingHorizontal: 20,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginTop: 10,
  },
  emptySub: {
    fontSize: 12,
    color: Colors.textMuted,
    textAlign: 'center',
    marginTop: 4,
  },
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
