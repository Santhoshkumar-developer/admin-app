import { CityStateMaster } from '../types/models';

export const INDIAN_STATES_AND_UTS: string[] = [
  'Andaman and Nicobar Islands',
  'Andhra Pradesh',
  'Arunachal Pradesh',
  'Assam',
  'Bihar',
  'Chandigarh',
  'Chhattisgarh',
  'Dadra and Nagar Haveli and Daman and Diu',
  'Delhi',
  'Goa',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jammu and Kashmir',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Ladakh',
  'Lakshadweep',
  'Madhya Pradesh',
  'Maharashtra',
  'Manipur',
  'Meghalaya',
  'Mizoram',
  'Nagaland',
  'Odisha',
  'Puducherry',
  'Punjab',
  'Rajasthan',
  'Sikkim',
  'Tamil Nadu',
  'Telangana',
  'Tripura',
  'Uttar Pradesh',
  'Uttarakhand',
  'West Bengal',
];

const DEFAULT_CITY_STATE_PAIRS: readonly [string, string][] = [
  // Tamil Nadu
  ['Coimbatore', 'Tamil Nadu'],
  ['Chennai', 'Tamil Nadu'],
  ['Madurai', 'Tamil Nadu'],
  ['Trichy', 'Tamil Nadu'],
  ['Salem', 'Tamil Nadu'],
  ['Tiruppur', 'Tamil Nadu'],
  ['Erode', 'Tamil Nadu'],
  ['Namakkal', 'Tamil Nadu'],
  ['Karur', 'Tamil Nadu'],
  ['Pollachi', 'Tamil Nadu'],
  ['Vellore', 'Tamil Nadu'],
  ['Hosur', 'Tamil Nadu'],
  ['Tirunelveli', 'Tamil Nadu'],
  ['Thoothukudi', 'Tamil Nadu'],
  ['Thanjavur', 'Tamil Nadu'],
  ['Dindigul', 'Tamil Nadu'],
  ['Nagercoil', 'Tamil Nadu'],
  ['Kanchipuram', 'Tamil Nadu'],
  ['Cuddalore', 'Tamil Nadu'],
  ['Kumbakonam', 'Tamil Nadu'],
  ['Sivakasi', 'Tamil Nadu'],
  ['Virudhunagar', 'Tamil Nadu'],
  ['Krishnagiri', 'Tamil Nadu'],
  ['Dharmapuri', 'Tamil Nadu'],
  ['Villupuram', 'Tamil Nadu'],
  ['Pudukkottai', 'Tamil Nadu'],
  ['Ooty', 'Tamil Nadu'],
  ['Karaikudi', 'Tamil Nadu'],

  // Karnataka
  ['Bengaluru', 'Karnataka'],
  ['Mysuru', 'Karnataka'],
  ['Mangaluru', 'Karnataka'],
  ['Hubballi-Dharwad', 'Karnataka'],
  ['Belagavi', 'Karnataka'],
  ['Kalaburagi', 'Karnataka'],
  ['Davanagere', 'Karnataka'],
  ['Ballari', 'Karnataka'],
  ['Shivamogga', 'Karnataka'],
  ['Tumakuru', 'Karnataka'],
  ['Udupi', 'Karnataka'],

  // Kerala
  ['Kochi', 'Kerala'],
  ['Thiruvananthapuram', 'Kerala'],
  ['Kozhikode', 'Kerala'],
  ['Thrissur', 'Kerala'],
  ['Kollam', 'Kerala'],
  ['Kannur', 'Kerala'],
  ['Palakkad', 'Kerala'],
  ['Alappuzha', 'Kerala'],
  ['Kottayam', 'Kerala'],
  ['Malappuram', 'Kerala'],

  // Telangana
  ['Hyderabad', 'Telangana'],
  ['Secunderabad', 'Telangana'],
  ['Warangal', 'Telangana'],
  ['Nizamabad', 'Telangana'],
  ['Karimnagar', 'Telangana'],
  ['Khammam', 'Telangana'],

  // Andhra Pradesh
  ['Visakhapatnam', 'Andhra Pradesh'],
  ['Vijayawada', 'Andhra Pradesh'],
  ['Guntur', 'Andhra Pradesh'],
  ['Tirupati', 'Andhra Pradesh'],
  ['Nellore', 'Andhra Pradesh'],
  ['Rajahmundry', 'Andhra Pradesh'],
  ['Kakinada', 'Andhra Pradesh'],
  ['Kurnool', 'Andhra Pradesh'],
  ['Anantapur', 'Andhra Pradesh'],
  ['Kadapa', 'Andhra Pradesh'],

  // Puducherry
  ['Puducherry', 'Puducherry'],

  // Maharashtra
  ['Mumbai', 'Maharashtra'],
  ['Pune', 'Maharashtra'],
  ['Nagpur', 'Maharashtra'],
  ['Nashik', 'Maharashtra'],
  ['Thane', 'Maharashtra'],
  ['Navi Mumbai', 'Maharashtra'],
  ['Aurangabad', 'Maharashtra'],
  ['Solapur', 'Maharashtra'],
  ['Kolhapur', 'Maharashtra'],
  ['Amravati', 'Maharashtra'],
  ['Sangli', 'Maharashtra'],

  // Delhi
  ['New Delhi', 'Delhi'],
  ['Delhi NCR', 'Delhi'],

  // Haryana
  ['Gurugram', 'Haryana'],
  ['Faridabad', 'Haryana'],
  ['Panipat', 'Haryana'],
  ['Ambala', 'Haryana'],
  ['Karnal', 'Haryana'],
  ['Hisar', 'Haryana'],
  ['Rohtak', 'Haryana'],

  // Uttar Pradesh
  ['Noida', 'Uttar Pradesh'],
  ['Ghaziabad', 'Uttar Pradesh'],
  ['Lucknow', 'Uttar Pradesh'],
  ['Kanpur', 'Uttar Pradesh'],
  ['Agra', 'Uttar Pradesh'],
  ['Varanasi', 'Uttar Pradesh'],
  ['Prayagraj', 'Uttar Pradesh'],
  ['Meerut', 'Uttar Pradesh'],
  ['Bareilly', 'Uttar Pradesh'],
  ['Aligarh', 'Uttar Pradesh'],
  ['Moradabad', 'Uttar Pradesh'],
  ['Gorakhpur', 'Uttar Pradesh'],

  // Gujarat
  ['Ahmedabad', 'Gujarat'],
  ['Surat', 'Gujarat'],
  ['Vadodara', 'Gujarat'],
  ['Rajkot', 'Gujarat'],
  ['Bhavnagar', 'Gujarat'],
  ['Jamnagar', 'Gujarat'],
  ['Gandhinagar', 'Gujarat'],
  ['Vapi', 'Gujarat'],
  ['Ankleshwar', 'Gujarat'],
  ['Bharuch', 'Gujarat'],

  // Rajasthan
  ['Jaipur', 'Rajasthan'],
  ['Jodhpur', 'Rajasthan'],
  ['Udaipur', 'Rajasthan'],
  ['Kota', 'Rajasthan'],
  ['Ajmer', 'Rajasthan'],
  ['Bikaner', 'Rajasthan'],
  ['Alwar', 'Rajasthan'],
  ['Bhilwara', 'Rajasthan'],

  // West Bengal
  ['Kolkata', 'West Bengal'],
  ['Howrah', 'West Bengal'],
  ['Siliguri', 'West Bengal'],
  ['Durgapur', 'West Bengal'],
  ['Asansol', 'West Bengal'],

  // Madhya Pradesh
  ['Indore', 'Madhya Pradesh'],
  ['Bhopal', 'Madhya Pradesh'],
  ['Jabalpur', 'Madhya Pradesh'],
  ['Gwalior', 'Madhya Pradesh'],
  ['Ujjain', 'Madhya Pradesh'],

  // Punjab & Chandigarh
  ['Ludhiana', 'Punjab'],
  ['Amritsar', 'Punjab'],
  ['Jalandhar', 'Punjab'],
  ['Patiala', 'Punjab'],
  ['Bathinda', 'Punjab'],
  ['Mohali', 'Punjab'],
  ['Chandigarh', 'Chandigarh'],

  // Bihar
  ['Patna', 'Bihar'],
  ['Gaya', 'Bihar'],
  ['Bhagalpur', 'Bihar'],
  ['Muzaffarpur', 'Bihar'],

  // Odisha
  ['Bhubaneswar', 'Odisha'],
  ['Cuttack', 'Odisha'],
  ['Rourkela', 'Odisha'],
  ['Puri', 'Odisha'],
  ['Sambalpur', 'Odisha'],

  // Jharkhand
  ['Ranchi', 'Jharkhand'],
  ['Jamshedpur', 'Jharkhand'],
  ['Dhanbad', 'Jharkhand'],
  ['Bokaro', 'Jharkhand'],

  // Chhattisgarh
  ['Raipur', 'Chhattisgarh'],
  ['Bhilai', 'Chhattisgarh'],
  ['Bilaspur', 'Chhattisgarh'],

  // Assam & North-East
  ['Guwahati', 'Assam'],
  ['Silchar', 'Assam'],
  ['Dibrugarh', 'Assam'],
  ['Agartala', 'Tripura'],
  ['Shillong', 'Meghalaya'],
  ['Imphal', 'Manipur'],
  ['Dimapur', 'Nagaland'],
  ['Kohima', 'Nagaland'],
  ['Aizawl', 'Mizoram'],
  ['Itanagar', 'Arunachal Pradesh'],
  ['Gangtok', 'Sikkim'],

  // Uttarakhand & Himachal Pradesh
  ['Dehradun', 'Uttarakhand'],
  ['Haridwar', 'Uttarakhand'],
  ['Roorkee', 'Uttarakhand'],
  ['Haldwani', 'Uttarakhand'],
  ['Rudrapur', 'Uttarakhand'],
  ['Shimla', 'Himachal Pradesh'],
  ['Baddi', 'Himachal Pradesh'],
  ['Dharamshala', 'Himachal Pradesh'],

  // Goa
  ['Panaji', 'Goa'],
  ['Margao', 'Goa'],
  ['Vasco da Gama', 'Goa'],

  // Jammu & Kashmir, Ladakh & Island/Coastal UTs
  ['Srinagar', 'Jammu and Kashmir'],
  ['Jammu', 'Jammu and Kashmir'],
  ['Leh', 'Ladakh'],
  ['Port Blair', 'Andaman and Nicobar Islands'],
  ['Silvassa', 'Dadra and Nagar Haveli and Daman and Diu'],
  ['Daman', 'Dadra and Nagar Haveli and Daman and Diu'],
  ['Kavaratti', 'Lakshadweep'],
];

const SEED_TIMESTAMP = '2026-05-20T09:00:00.000Z';

export const SEED_CITY_STATES: CityStateMaster[] = DEFAULT_CITY_STATE_PAIRS.map(
  ([city, state], idx) => ({
    city_id: `CTY${String(idx + 1).padStart(3, '0')}`,
    city,
    state,
    active: true,
    updated_at: SEED_TIMESTAMP,
  })
);

/**
 * Resolves the state name for a given city from the live City-State Master list
 * (falling back to the default Indian City-State master list if needed).
 */
export function findStateForCity(
  cityName: string,
  cityStates: CityStateMaster[]
): string | undefined {
  const clean = cityName.trim().toLowerCase();
  if (!clean) return undefined;

  const source = cityStates.length > 0 ? cityStates : SEED_CITY_STATES;
  const match = source.find(
    item => !item.is_deleted && item.city.trim().toLowerCase() === clean
  );
  if (match) return match.state;

  const fallbackMatch = SEED_CITY_STATES.find(
    item => item.city.trim().toLowerCase() === clean
  );
  return fallbackMatch?.state;
}
