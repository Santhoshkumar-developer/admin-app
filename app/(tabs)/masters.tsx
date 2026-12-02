import React, { useEffect, useMemo, useState } from 'react';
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
import { CustomerFormModal } from '../../src/components/CustomerFormModal';
import { INDIAN_STATES_AND_UTS } from '../../src/data/indianCitiesStates';
import { useAdminStore } from '../../src/store/adminStore';
import { Colors, Shadows } from '../../src/theme/colors';
import {
  CityStateMaster,
  CustomerMaster,
  CustomerType,
  InventoryItem,
  VehicleMaster,
} from '../../src/types/models';

type MasterTab = 'customers' | 'inventory' | 'vehicles' | 'cities' | 'deleted';
type DeletedCategoryFilter =
  | 'All'
  | 'Customers'
  | 'Inventory'
  | 'Vehicles'
  | 'City & State';

interface DeletedRecordRow {
  kind: 'customer' | 'inventory' | 'vehicle' | 'city';
  categoryLabel: Exclude<DeletedCategoryFilter, 'All'>;
  id: string;
  title: string;
  subtitle: string;
  deleted_at?: string;
  deleted_by?: string;
}

function formatDeletedTimestamp(iso?: string): string {
  if (!iso) return 'Recently';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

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
  const cityStates = useAdminStore(s => s.cityStates);
  const orders = useAdminStore(s => s.orders);

  const isSuperAdmin = useAdminStore(s => s.isSuperAdmin);
  const canManageMasters = useAdminStore(s => s.canManageMasters);
  const canSoftDelete = useAdminStore(s => s.canSoftDelete);
  const canHardDelete = useAdminStore(s => s.canHardDelete);

  const toggleCustomerActive = useAdminStore(s => s.toggleCustomerActive);
  const softDeleteCustomer = useAdminStore(s => s.softDeleteCustomer);
  const restoreCustomer = useAdminStore(s => s.restoreCustomer);
  const deleteCustomer = useAdminStore(s => s.deleteCustomer);

  const createInventoryItem = useAdminStore(s => s.createInventoryItem);
  const updateInventoryItem = useAdminStore(s => s.updateInventoryItem);
  const toggleInventoryActive = useAdminStore(s => s.toggleInventoryActive);
  const softDeleteInventoryItem = useAdminStore(s => s.softDeleteInventoryItem);
  const restoreInventoryItem = useAdminStore(s => s.restoreInventoryItem);
  const deleteInventoryItem = useAdminStore(s => s.deleteInventoryItem);

  const createVehicle = useAdminStore(s => s.createVehicle);
  const updateVehicle = useAdminStore(s => s.updateVehicle);
  const toggleVehicleActive = useAdminStore(s => s.toggleVehicleActive);
  const softDeleteVehicle = useAdminStore(s => s.softDeleteVehicle);
  const restoreVehicle = useAdminStore(s => s.restoreVehicle);
  const deleteVehicle = useAdminStore(s => s.deleteVehicle);

  const createCityState = useAdminStore(s => s.createCityState);
  const updateCityState = useAdminStore(s => s.updateCityState);
  const toggleCityStateActive = useAdminStore(s => s.toggleCityStateActive);
  const softDeleteCityState = useAdminStore(s => s.softDeleteCityState);
  const restoreCityState = useAdminStore(s => s.restoreCityState);
  const deleteCityState = useAdminStore(s => s.deleteCityState);

  const superAdmin = isSuperAdmin();
  const canEditMasters = canManageMasters();
  const allowSoftDelete = canSoftDelete();
  const allowHardDelete = canHardDelete();

  const [activeTab, setActiveTab] = useState<MasterTab>('customers');
  const [searchQuery, setSearchQuery] = useState('');
  const [customerFilter, setCustomerFilter] = useState<string>('All');
  const [inventoryFilter, setInventoryFilter] = useState<string>('All');
  const [vehicleFilter, setVehicleFilter] = useState<string>('All');
  const [cityFilter, setCityFilter] = useState<string>('All');
  const [deletedFilter, setDeletedFilter] =
    useState<DeletedCategoryFilter>('All');
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg(prev => (prev === msg ? null : prev));
    }, 3200);
  };

  useEffect(() => {
    if (!superAdmin && activeTab === 'deleted') {
      setActiveTab('customers');
    }
  }, [superAdmin, activeTab]);

  // Separate active (non-deleted) records from soft-deleted records
  const liveCustomers = useMemo(
    () => customers.filter(c => !c.is_deleted),
    [customers]
  );
  const liveInventory = useMemo(
    () => inventory.filter(i => !i.is_deleted),
    [inventory]
  );
  const liveVehicles = useMemo(
    () => vehicles.filter(v => !v.is_deleted),
    [vehicles]
  );
  const liveCityStates = useMemo(
    () => cityStates.filter(c => !c.is_deleted),
    [cityStates]
  );

  const deletedCustomers = useMemo(
    () => customers.filter(c => Boolean(c.is_deleted)),
    [customers]
  );
  const deletedInventory = useMemo(
    () => inventory.filter(i => Boolean(i.is_deleted)),
    [inventory]
  );
  const deletedVehicles = useMemo(
    () => vehicles.filter(v => Boolean(v.is_deleted)),
    [vehicles]
  );
  const deletedCityStates = useMemo(
    () => cityStates.filter(c => Boolean(c.is_deleted)),
    [cityStates]
  );

  const totalDeletedCount =
    deletedCustomers.length +
    deletedInventory.length +
    deletedVehicles.length +
    deletedCityStates.length;

  const allDeletedRecords = useMemo<DeletedRecordRow[]>(() => {
    const rows: DeletedRecordRow[] = [
      ...deletedCustomers.map(c => ({
        kind: 'customer' as const,
        categoryLabel: 'Customers' as const,
        id: c.customer_id,
        title: c.name,
        subtitle: `+91 ${c.mobile} · ${c.city}${c.company_name ? ` · ${c.company_name}` : ''}`,
        deleted_at: c.deleted_at,
        deleted_by: c.deleted_by,
      })),
      ...deletedInventory.map(i => ({
        kind: 'inventory' as const,
        categoryLabel: 'Inventory' as const,
        id: i.item_id,
        title: i.name,
        subtitle: `Volume: ${i.volume_cft} CFT`,
        deleted_at: i.deleted_at,
        deleted_by: i.deleted_by,
      })),
      ...deletedVehicles.map(v => ({
        kind: 'vehicle' as const,
        categoryLabel: 'Vehicles' as const,
        id: v.vehicle_id,
        title: v.name,
        subtitle: `Capacity: ${v.capacity_cft} CFT · Rate: ₹${v.rate_per_km}/km`,
        deleted_at: v.deleted_at,
        deleted_by: v.deleted_by,
      })),
      ...deletedCityStates.map(c => ({
        kind: 'city' as const,
        categoryLabel: 'City & State' as const,
        id: c.city_id,
        title: c.city,
        subtitle: c.state,
        deleted_at: c.deleted_at,
        deleted_by: c.deleted_by,
      })),
    ];
    return rows.sort((a, b) => {
      const ta = a.deleted_at ? new Date(a.deleted_at).getTime() : 0;
      const tb = b.deleted_at ? new Date(b.deleted_at).getTime() : 0;
      return tb - ta;
    });
  }, [deletedCustomers, deletedInventory, deletedVehicles, deletedCityStates]);

  const filteredDeletedRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allDeletedRecords.filter(row => {
      if (deletedFilter !== 'All' && row.categoryLabel !== deletedFilter) {
        return false;
      }
      if (!q) return true;
      return (
        row.title.toLowerCase().includes(q) ||
        row.id.toLowerCase().includes(q) ||
        row.subtitle.toLowerCase().includes(q) ||
        row.categoryLabel.toLowerCase().includes(q) ||
        (row.deleted_by || '').toLowerCase().includes(q)
      );
    });
  }, [allDeletedRecords, deletedFilter, searchQuery]);

  // Customer Modal State
  const [customerModalVisible, setCustomerModalVisible] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<CustomerMaster | null>(null);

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

  // City-State Modal State
  const [cityModalVisible, setCityModalVisible] = useState(false);
  const [editingCityState, setEditingCityState] =
    useState<CityStateMaster | null>(null);
  const [csCity, setCsCity] = useState('');
  const [csState, setCsState] = useState('');

  // Linked order count per customer
  const customerOrderCounts = useMemo(() => {
    const map: Record<string, number> = {};
    liveCustomers.forEach(c => {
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
  }, [liveCustomers, orders]);

  // Filtered Customers
  const filteredCustomers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return liveCustomers.filter(c => {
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
  }, [liveCustomers, searchQuery, customerFilter]);

  // Filtered Inventory
  const filteredInventory = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return liveInventory.filter(item => {
      if (inventoryFilter === 'Active' && !item.active) return false;
      if (inventoryFilter === 'Inactive' && item.active) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.item_id.toLowerCase().includes(q) ||
        String(item.volume_cft).includes(q)
      );
    });
  }, [liveInventory, searchQuery, inventoryFilter]);

  // Summary Stats
  const customerStats = useMemo(() => {
    const active = liveCustomers.filter(c => c.active).length;
    const b2b = liveCustomers.filter(
      c => c.customer_type === 'Corporate' || c.customer_type === 'Broker'
    ).length;
    return { total: liveCustomers.length, active, b2b };
  }, [liveCustomers]);

  const inventoryStats = useMemo(() => {
    const active = liveInventory.filter(i => i.active).length;
    const totalVolume = liveInventory.reduce((sum, i) => sum + i.volume_cft, 0);
    return { total: liveInventory.length, active, totalVolume };
  }, [liveInventory]);

  // Open Customer Modal
  const openAddCustomer = () => {
    setEditingCustomer(null);
    setCustomerModalVisible(true);
  };

  const openEditCustomer = (c: CustomerMaster) => {
    setEditingCustomer(c);
    setCustomerModalVisible(true);
  };

  const [isSavingMaster, setIsSavingMaster] = useState(false);

  const confirmDeleteCustomer = (c: CustomerMaster) => {
    Alert.alert(
      'Move Customer to Trash',
      superAdmin
        ? `Soft delete ${c.name} (${c.customer_id})? You can restore or permanently delete it anytime from the Deleted tab.`
        : `Soft delete ${c.name} (${c.customer_id})? It will be hidden from active lists. Only a Super Admin can restore or permanently delete it.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Soft Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await softDeleteCustomer(c.customer_id);
              showToast(`${c.name} moved to Trash.`);
            } catch (err: any) {
              Alert.alert('Not Allowed', err?.message || 'Unable to delete.');
            }
          },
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
      'Move Inventory Item to Trash',
      superAdmin
        ? `Soft delete ${item.name} (${item.item_id})? You can restore or permanently delete it anytime from the Deleted tab.`
        : `Soft delete ${item.name} (${item.item_id})? It will be hidden from active lists. Only a Super Admin can restore or permanently delete it.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Soft Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await softDeleteInventoryItem(item.item_id);
              showToast(`${item.name} moved to Trash.`);
            } catch (err: any) {
              Alert.alert('Not Allowed', err?.message || 'Unable to delete.');
            }
          },
        },
      ]
    );
  };

  // Filtered Vehicles & Stats
  const filteredVehicles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return liveVehicles.filter(v => {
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
  }, [liveVehicles, searchQuery, vehicleFilter]);

  const vehicleStats = useMemo(() => {
    const active = liveVehicles.filter(v => v.active).length;
    const avgRate =
      liveVehicles.length > 0
        ? Math.round(
            liveVehicles.reduce((sum, v) => sum + (v.rate_per_km || 0), 0) /
              liveVehicles.length
          )
        : 0;
    return { total: liveVehicles.length, active, avgRate };
  }, [liveVehicles]);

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
      'Move Vehicle to Trash',
      superAdmin
        ? `Soft delete ${v.name} (${v.vehicle_id})? You can restore or permanently delete it anytime from the Deleted tab.`
        : `Soft delete ${v.name} (${v.vehicle_id})? It will be hidden from active lists. Only a Super Admin can restore or permanently delete it.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Soft Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await softDeleteVehicle(v.vehicle_id);
              showToast(`${v.name} moved to Trash.`);
            } catch (err: any) {
              Alert.alert('Not Allowed', err?.message || 'Unable to delete.');
            }
          },
        },
      ]
    );
  };

  // Filtered City-State Master & Stats
  const cityStateFilterStates = useMemo(() => {
    const unique = new Set<string>();
    liveCityStates.forEach(item => {
      if (item.state.trim()) unique.add(item.state.trim());
    });
    return Array.from(unique).sort((a, b) => a.localeCompare(b));
  }, [liveCityStates]);

  const filteredCityStates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return liveCityStates.filter(item => {
      if (cityFilter === 'Active' && !item.active) return false;
      if (cityFilter === 'Inactive' && item.active) return false;
      if (
        cityFilter !== 'All' &&
        cityFilter !== 'Active' &&
        cityFilter !== 'Inactive' &&
        item.state !== cityFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        item.city.toLowerCase().includes(q) ||
        item.state.toLowerCase().includes(q) ||
        item.city_id.toLowerCase().includes(q)
      );
    });
  }, [liveCityStates, searchQuery, cityFilter]);

  const cityStateStats = useMemo(() => {
    const active = liveCityStates.filter(c => c.active).length;
    const stateCount = new Set(
      liveCityStates.map(c => c.state.trim()).filter(Boolean)
    ).size;
    return { total: liveCityStates.length, active, stateCount };
  }, [liveCityStates]);

  const suggestedStates = useMemo(() => {
    const q = csState.trim().toLowerCase();
    const allStates = Array.from(
      new Set([...INDIAN_STATES_AND_UTS, ...cityStateFilterStates])
    ).sort((a, b) => a.localeCompare(b));
    if (!q) return allStates.slice(0, 12);
    return allStates.filter(st => st.toLowerCase().includes(q)).slice(0, 12);
  }, [csState, cityStateFilterStates]);

  const openAddCityState = () => {
    setEditingCityState(null);
    setCsCity('');
    setCsState('');
    setCityModalVisible(true);
  };

  const openEditCityState = (item: CityStateMaster) => {
    setEditingCityState(item);
    setCsCity(item.city);
    setCsState(item.state);
    setCityModalVisible(true);
  };

  const handleSaveCityState = async () => {
    if (!csCity.trim()) {
      Alert.alert('Required', 'Please enter city name.');
      return;
    }
    if (!csState.trim()) {
      Alert.alert('Required', 'Please enter or select state name.');
      return;
    }

    if (isSavingMaster) return;
    setIsSavingMaster(true);
    try {
      if (editingCityState) {
        await updateCityState(editingCityState.city_id, {
          city: csCity.trim(),
          state: csState.trim(),
        });
      } else {
        await createCityState({
          city: csCity.trim(),
          state: csState.trim(),
        });
      }
      setCityModalVisible(false);
    } catch (err: any) {
      Alert.alert('Duplicate or Error', err?.message || 'Unable to save city.');
    } finally {
      setIsSavingMaster(false);
    }
  };

  const confirmDeleteCityState = (item: CityStateMaster) => {
    Alert.alert(
      'Move City to Trash',
      superAdmin
        ? `Soft delete ${item.city}, ${item.state} (${item.city_id})? You can restore or permanently delete it anytime from the Deleted tab.`
        : `Soft delete ${item.city}, ${item.state} (${item.city_id})? It will be hidden from active lists. Only a Super Admin can restore or permanently delete it.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Soft Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await softDeleteCityState(item.city_id);
              showToast(`${item.city} moved to Trash.`);
            } catch (err: any) {
              Alert.alert('Not Allowed', err?.message || 'Unable to delete.');
            }
          },
        },
      ]
    );
  };

  const handleRestoreDeletedRecord = async (row: DeletedRecordRow) => {
    try {
      if (row.kind === 'customer') {
        await restoreCustomer(row.id);
      } else if (row.kind === 'inventory') {
        await restoreInventoryItem(row.id);
      } else if (row.kind === 'vehicle') {
        await restoreVehicle(row.id);
      } else {
        await restoreCityState(row.id);
      }
      showToast(`Restored ${row.title} to ${row.categoryLabel}.`);
    } catch (err: any) {
      Alert.alert('Restore Failed', err?.message || 'Unable to restore record.');
    }
  };

  const confirmPermanentDeleteRecord = (row: DeletedRecordRow) => {
    Alert.alert(
      'Permanently Delete Record',
      `Permanently remove "${row.title}" (${row.id}) from ${row.categoryLabel}? This cannot be undone and deletes the row from Google Sheets forever.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete Forever',
          style: 'destructive',
          onPress: async () => {
            try {
              if (row.kind === 'customer') {
                await deleteCustomer(row.id);
              } else if (row.kind === 'inventory') {
                await deleteInventoryItem(row.id);
              } else if (row.kind === 'vehicle') {
                await deleteVehicle(row.id);
              } else {
                await deleteCityState(row.id);
              }
              showToast(`Permanently deleted ${row.title}.`);
            } catch (err: any) {
              Alert.alert(
                'Delete Failed',
                err?.message || 'Unable to permanently delete record.'
              );
            }
          },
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

          {canEditMasters && activeTab !== 'deleted' && (
            <TouchableOpacity
              style={styles.addBtn}
              onPress={
                activeTab === 'customers'
                  ? openAddCustomer
                  : activeTab === 'inventory'
                  ? openAddInventory
                  : activeTab === 'vehicles'
                  ? openAddVehicle
                  : openAddCityState
              }
              activeOpacity={0.85}
            >
              <Ionicons name="add" size={18} color={Colors.navyDeep} />
              <Text style={styles.addBtnText}>
                {activeTab === 'customers'
                  ? 'Customer'
                  : activeTab === 'inventory'
                  ? 'Item'
                  : activeTab === 'vehicles'
                  ? 'Vehicle'
                  : 'City'}
              </Text>
            </TouchableOpacity>
          )}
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
        ) : activeTab === 'vehicles' ? (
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
        ) : activeTab === 'cities' ? (
          <View style={styles.kpiRow}>
            <View style={styles.kpiItem}>
              <Text style={styles.kpiValue}>{cityStateStats.total}</Text>
              <Text style={styles.kpiLabel}>Total Cities</Text>
            </View>
            <View style={styles.kpiDivider} />
            <View style={styles.kpiItem}>
              <Text style={[styles.kpiValue, { color: '#34D399' }]}>
                {cityStateStats.active}
              </Text>
              <Text style={styles.kpiLabel}>Active</Text>
            </View>
            <View style={styles.kpiDivider} />
            <View style={styles.kpiItem}>
              <Text style={[styles.kpiValue, { color: '#60A5FA' }]}>
                {cityStateStats.stateCount}
              </Text>
              <Text style={styles.kpiLabel}>States / UTs</Text>
            </View>
          </View>
        ) : (
          <View style={styles.kpiRow}>
            <View style={styles.kpiItem}>
              <Text style={[styles.kpiValue, { color: '#FDA4AF' }]}>
                {totalDeletedCount}
              </Text>
              <Text style={styles.kpiLabel}>In Trash</Text>
            </View>
            <View style={styles.kpiDivider} />
            <View style={styles.kpiItem}>
              <Text style={styles.kpiValue}>
                {deletedCustomers.length + deletedInventory.length}
              </Text>
              <Text style={styles.kpiLabel}>Cust / Inv</Text>
            </View>
            <View style={styles.kpiDivider} />
            <View style={styles.kpiItem}>
              <Text style={styles.kpiValue}>
                {deletedVehicles.length + deletedCityStates.length}
              </Text>
              <Text style={styles.kpiLabel}>Veh / Cities</Text>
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
                : activeTab === 'vehicles'
                ? 'Search vehicle name, ID, CFT, or rate/km...'
                : activeTab === 'cities'
                ? 'Search city, state, or ID...'
                : 'Search deleted items, ID, or deleted by...'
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
              Customers ({liveCustomers.length})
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
              Inventory ({liveInventory.length})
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
              Vehicles ({liveVehicles.length})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.statusChip,
              activeTab === 'cities' && styles.statusChipActive,
            ]}
            onPress={() => {
              setActiveTab('cities');
              setSearchQuery('');
            }}
          >
            <MaterialCommunityIcons
              name="map-marker-radius"
              size={14}
              color={
                activeTab === 'cities' ? Colors.white : Colors.textSecondary
              }
            />
            <Text
              style={[
                styles.statusChipText,
                activeTab === 'cities' && styles.statusChipTextActive,
              ]}
            >
              City & State ({liveCityStates.length})
            </Text>
          </TouchableOpacity>

          {superAdmin && (
            <TouchableOpacity
              style={[
                styles.statusChip,
                styles.trashTabChip,
                activeTab === 'deleted' && styles.trashTabChipActive,
              ]}
              onPress={() => {
                setActiveTab('deleted');
                setSearchQuery('');
              }}
            >
              <Ionicons
                name="trash-bin-outline"
                size={14}
                color={activeTab === 'deleted' ? Colors.white : Colors.roseDark}
              />
              <Text
                style={[
                  styles.statusChipText,
                  { color: Colors.roseDark },
                  activeTab === 'deleted' && styles.statusChipTextActive,
                ]}
              >
                Deleted ({totalDeletedCount})
              </Text>
            </TouchableOpacity>
          )}
        </ScrollView>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {toastMsg && (
          <View style={styles.toastBanner}>
            <Ionicons
              name="checkmark-circle"
              size={17}
              color={Colors.emeraldDark}
            />
            <Text style={styles.toastText}>{toastMsg}</Text>
          </View>
        )}

        {/* Filter Chips */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.filterScroll}
          contentContainerStyle={styles.filterContent}
        >
          {(activeTab === 'customers'
            ? ['All', 'Active', 'Inactive', ...CUSTOMER_TYPES]
            : activeTab === 'cities'
            ? ['All', 'Active', 'Inactive', ...cityStateFilterStates]
            : activeTab === 'deleted'
            ? ['All', 'Customers', 'Inventory', 'Vehicles', 'City & State']
            : ['All', 'Active', 'Inactive']
          ).map(chip => {
            const selected =
              activeTab === 'customers'
                ? customerFilter === chip
                : activeTab === 'inventory'
                ? inventoryFilter === chip
                : activeTab === 'vehicles'
                ? vehicleFilter === chip
                : activeTab === 'cities'
                ? cityFilter === chip
                : deletedFilter === chip;
            return (
              <TouchableOpacity
                key={chip}
                style={[styles.filterChip, selected && styles.filterChipActive]}
                onPress={() =>
                  activeTab === 'customers'
                    ? setCustomerFilter(chip)
                    : activeTab === 'inventory'
                    ? setInventoryFilter(chip)
                    : activeTab === 'vehicles'
                    ? setVehicleFilter(chip)
                    : activeTab === 'cities'
                    ? setCityFilter(chip)
                    : setDeletedFilter(chip as DeletedCategoryFilter)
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

                  {canEditMasters && (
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
                      {allowSoftDelete && (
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
                            {superAdmin ? 'Trash' : 'Soft Delete'}
                          </Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  )}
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

                {canEditMasters && (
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
                    {allowSoftDelete && (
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
                          {superAdmin ? 'Trash' : 'Soft Delete'}
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>
                )}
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

                {canEditMasters && (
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
                    {allowSoftDelete && (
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
                          {superAdmin ? 'Trash' : 'Soft Delete'}
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>
                )}
                </View>
              ))
            ))}

        {/* CITY & STATE MASTER LIST */}
        {activeTab === 'cities' &&
          (filteredCityStates.length === 0 ? (
            <View style={styles.emptyBox}>
              <MaterialCommunityIcons
                name="map-marker-radius-outline"
                size={42}
                color={Colors.textMuted}
              />
              <Text style={styles.emptyTitle}>No Cities Found</Text>
              <Text style={styles.emptySub}>
                Try adjusting your search or tap "+ City" to add a City-State
                mapping.
              </Text>
            </View>
          ) : (
            filteredCityStates.map(item => (
              <View key={item.city_id} style={styles.card}>
                <View style={styles.cardHeader}>
                  <View style={{ flex: 1 }}>
                    <View style={styles.titleRow}>
                      <Text style={styles.cardTitle}>{item.city}</Text>
                      <Text style={styles.idTag}>{item.city_id}</Text>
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
                  <View style={styles.typePill}>
                    <Text style={styles.typePillText}>{item.state}</Text>
                  </View>
                </View>

                {canEditMasters && (
                  <View style={styles.cardActions}>
                    <TouchableOpacity
                      style={styles.actionBtn}
                      onPress={() => openEditCityState(item)}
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
                      onPress={() => toggleCityStateActive(item.city_id)}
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
                    {allowSoftDelete && (
                      <TouchableOpacity
                        style={styles.actionBtn}
                        onPress={() => confirmDeleteCityState(item)}
                      >
                        <Ionicons
                          name="trash-outline"
                          size={15}
                          color={Colors.roseDark}
                        />
                        <Text
                          style={[styles.actionBtnText, { color: Colors.roseDark }]}
                        >
                          {superAdmin ? 'Trash' : 'Soft Delete'}
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>
                )}
              </View>
            ))
          ))}

        {/* SUPER ADMIN DELETED / TRASH VIEW */}
        {superAdmin && activeTab === 'deleted' && (
          <>
            <View style={styles.trashNoticeBanner}>
              <MaterialCommunityIcons
                name="shield-crown-outline"
                size={18}
                color={Colors.navyDeep}
              />
              <Text style={styles.trashNoticeText}>
                Super Admin Trash Control — Soft-deleted master records are
                hidden from active screens. Restore any item or permanently
                delete it from Google Sheets.
              </Text>
            </View>

            {filteredDeletedRecords.length === 0 ? (
              <View style={styles.emptyBox}>
                <Ionicons
                  name="trash-bin-outline"
                  size={42}
                  color={Colors.textMuted}
                />
                <Text style={styles.emptyTitle}>Trash is Empty</Text>
                <Text style={styles.emptySub}>
                  No soft-deleted master records match the current filter.
                </Text>
              </View>
            ) : (
              filteredDeletedRecords.map(row => (
                <View
                  key={`${row.kind}-${row.id}`}
                  style={[styles.card, styles.deletedCard]}
                >
                  <View style={styles.cardHeader}>
                    <View style={{ flex: 1 }}>
                      <View style={styles.titleRow}>
                        <Text style={styles.cardTitle}>{row.title}</Text>
                        <Text style={styles.idTag}>{row.id}</Text>
                      </View>
                      <Text style={styles.companyText}>{row.subtitle}</Text>
                    </View>
                    <View style={styles.deletedCategoryPill}>
                      <Text style={styles.deletedCategoryPillText}>
                        {row.categoryLabel}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.deletedAuditRow}>
                    <Ionicons
                      name="time-outline"
                      size={13}
                      color={Colors.roseDark}
                    />
                    <Text style={styles.deletedAuditText}>
                      Deleted by {row.deleted_by || 'Admin'} •{' '}
                      {formatDeletedTimestamp(row.deleted_at)}
                    </Text>
                  </View>

                  <View style={styles.deletedActionsRow}>
                    <TouchableOpacity
                      style={styles.restoreBtn}
                      onPress={() => handleRestoreDeletedRecord(row)}
                      activeOpacity={0.85}
                    >
                      <Ionicons
                        name="refresh-circle-outline"
                        size={16}
                        color={Colors.emeraldDark}
                      />
                      <Text style={styles.restoreBtnText}>Restore</Text>
                    </TouchableOpacity>

                    {allowHardDelete && (
                      <TouchableOpacity
                        style={styles.permDeleteBtn}
                        onPress={() => confirmPermanentDeleteRecord(row)}
                        activeOpacity={0.85}
                      >
                        <Ionicons
                          name="trash"
                          size={15}
                          color={Colors.white}
                        />
                        <Text style={styles.permDeleteBtnText}>
                          Permanent Delete
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </View>
              ))
            )}
          </>
        )}
      </ScrollView>

      {/* CUSTOMER ADD/EDIT MODAL */}
      <CustomerFormModal
        visible={customerModalVisible}
        editingCustomer={editingCustomer}
        onClose={() => setCustomerModalVisible(false)}
      />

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

      {/* CITY & STATE ADD/EDIT MODAL */}
      <Modal
        visible={cityModalVisible}
        animationType="slide"
        transparent
        statusBarTranslucent
        onRequestClose={() => setCityModalVisible(false)}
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
                {editingCityState ? 'Edit City & State' : 'New City & State'}
              </Text>
              <TouchableOpacity onPress={() => setCityModalVisible(false)}>
                <Ionicons name="close" size={22} color={Colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              <Text style={styles.fieldLabel}>City Name *</Text>
              <TextInput
                style={styles.input}
                value={csCity}
                onChangeText={setCsCity}
                placeholder="e.g. Coimbatore, Chennai, Bengaluru"
                placeholderTextColor={Colors.textMuted}
              />

              <Text style={styles.fieldLabel}>State / Union Territory *</Text>
              <TextInput
                style={styles.input}
                value={csState}
                onChangeText={setCsState}
                placeholder="e.g. Tamil Nadu, Karnataka"
                placeholderTextColor={Colors.textMuted}
              />

              <Text style={styles.fieldLabel}>Quick Select State</Text>
              <View style={styles.chipWrap}>
                {suggestedStates.map(st => {
                  const active =
                    csState.trim().toLowerCase() === st.toLowerCase();
                  return (
                    <TouchableOpacity
                      key={st}
                      style={[
                        styles.modalChip,
                        active && styles.modalChipActive,
                      ]}
                      onPress={() => setCsState(st)}
                    >
                      <Text
                        style={[
                          styles.modalChipText,
                          active && styles.modalChipTextActive,
                        ]}
                      >
                        {st}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <TouchableOpacity
                style={[styles.saveBtn, isSavingMaster && { opacity: 0.75 }]}
                onPress={handleSaveCityState}
                disabled={isSavingMaster}
              >
                {isSavingMaster ? (
                  <LoadingDots color="#FFFFFF" />
                ) : (
                  <Text style={styles.saveBtnText}>
                    {editingCityState ? 'Update City' : 'Save City'}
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
  trashTabChip: {
    backgroundColor: Colors.roseLight,
    borderWidth: 1,
    borderColor: '#FECDD3',
  },
  trashTabChipActive: {
    backgroundColor: Colors.roseDark,
    borderColor: Colors.roseDark,
  },
  toastBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.emeraldLight,
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 12,
  },
  toastText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.emeraldDark,
    flex: 1,
  },
  trashNoticeBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: Colors.amberLight,
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
  },
  trashNoticeText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.navyDeep,
    flex: 1,
    lineHeight: 17,
  },
  deletedCard: {
    borderColor: '#FECDD3',
    backgroundColor: '#FFFBFB',
  },
  deletedCategoryPill: {
    backgroundColor: Colors.roseLight,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  deletedCategoryPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.roseDark,
  },
  deletedAuditRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: Colors.roseLight,
  },
  deletedAuditText: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.roseDark,
    flex: 1,
  },
  deletedActionsRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: Colors.borderSubtle,
  },
  restoreBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: Colors.emeraldLight,
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  restoreBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.emeraldDark,
  },
  permDeleteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: Colors.roseDark,
  },
  permDeleteBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.white,
  },
});
