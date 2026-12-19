import type { Vehicle, VehicleCategory } from '@/types';
import { daysAgo } from '@/lib/date';

export const CATEGORIES: { id: VehicleCategory; en: string; hi: string; blurb: string }[] = [
  { id: 'tractor', en: 'Tractors', hi: 'ट्रैक्टर', blurb: 'Mahindra, Swaraj, John Deere & more' },
  { id: 'car', en: 'Cars / Four-wheelers', hi: 'कार / चार पहिया', blurb: 'SUVs, sedans & family MPVs' },
  { id: 'matador', en: 'Matador', hi: 'मेटाडोर', blurb: 'Passenger vans & travellers' },
  { id: 'pickup', en: 'Pickup Vehicles', hi: 'पिकअप वाहन', blurb: 'Load carriers for every route' },
  { id: 'jcb', en: 'JCB', hi: 'जेसीबी', blurb: 'Backhoe loaders & earthmovers' },
  { id: 'harvester', en: 'Harvesters', hi: 'हार्वेस्टर', blurb: 'Combine harvesters for every crop' },
];

export const LOCATIONS = ['Bawdikheda', 'Betul', 'Multai', 'Amla', 'Chhindwara', 'Harda', 'Itarsi', 'Narmadapuram', 'Sarni', 'Pandhurna'] as const;

type Seed = Omit<Vehicle, 'id' | 'listedAt' | 'status' | 'description' | 'specs'> & { days: number; specs?: Record<string, string>; description?: string; status?: Vehicle['status'] };

const seeds: Seed[] = [
  // Tractors
  { brand: 'Mahindra', model: '575 DI XP Plus', category: 'tractor', condition: 'new', year: 2026, price: 735000, location: 'Bawdikheda', fuel: 'Diesel', power: '47 HP', transmission: '8F + 2R', usage: '0 hrs', owners: 0, color: '#c8262c', featured: true, financeAvailable: true, days: 3, specs: { 'Lifting capacity': '1,500 kg', 'Cylinders': '4', 'PTO HP': '42', 'Brakes': 'Oil-immersed', 'Warranty': '6 years' } },
  { brand: 'Swaraj', model: '744 FE', category: 'tractor', condition: 'used', year: 2021, price: 520000, location: 'Betul', fuel: 'Diesel', power: '48 HP', transmission: '8F + 2R', usage: '2,350 hrs', owners: 1, color: '#d8452b', featured: true, financeAvailable: true, days: 6, specs: { 'Lifting capacity': '1,700 kg', 'Cylinders': '3', 'Tyres': '70% remaining', 'Brakes': 'Oil-immersed', 'RC': 'Clear, transferable' } },
  { brand: 'John Deere', model: '5050 D', category: 'tractor', condition: 'new', year: 2026, price: 865000, location: 'Bawdikheda', fuel: 'Diesel', power: '50 HP', transmission: '8F + 4R', usage: '0 hrs', owners: 0, color: '#367c2b', featured: true, financeAvailable: true, days: 2, specs: { 'Lifting capacity': '1,600 kg', 'Cylinders': '3', 'PTO HP': '42.5', 'Steering': 'Power', 'Warranty': '5 years' } },
  { brand: 'Sonalika', model: 'DI 745 III Sikander', category: 'tractor', condition: 'used', year: 2022, price: 545000, location: 'Multai', fuel: 'Diesel', power: '50 HP', transmission: '8F + 2R', usage: '1,620 hrs', owners: 1, color: '#c22a2a', featured: false, financeAvailable: true, days: 12 },
  { brand: 'New Holland', model: '3630 TX Plus', category: 'tractor', condition: 'new', year: 2026, price: 890000, location: 'Harda', fuel: 'Diesel', power: '55 HP', transmission: '12F + 3R', usage: '0 hrs', owners: 0, color: '#1f5fb5', featured: false, financeAvailable: true, days: 9 },
  { brand: 'Massey Ferguson', model: '1035 DI', category: 'tractor', condition: 'used', year: 2019, price: 365000, location: 'Amla', fuel: 'Diesel', power: '36 HP', transmission: '8F + 2R', usage: '3,900 hrs', owners: 2, color: '#b8282e', featured: false, financeAvailable: true, days: 18 },
  { brand: 'Kubota', model: 'MU4501 2WD', category: 'tractor', condition: 'new', year: 2026, price: 812000, location: 'Itarsi', fuel: 'Diesel', power: '45 HP', transmission: '8F + 4R', usage: '0 hrs', owners: 0, color: '#e2701e', featured: false, financeAvailable: true, days: 21 },
  { brand: 'Eicher', model: '380 Super DI', category: 'tractor', condition: 'used', year: 2020, price: 410000, location: 'Bawdikheda', fuel: 'Diesel', power: '40 HP', transmission: '8F + 2R', usage: '2,980 hrs', owners: 1, color: '#2a62b0', featured: false, financeAvailable: true, days: 26, status: 'reserved' },
  // Cars
  { brand: 'Mahindra', model: 'Scorpio-N Z8', category: 'car', condition: 'new', year: 2026, price: 1899000, location: 'Bawdikheda', fuel: 'Diesel', power: '172 bhp', transmission: '6-speed Manual', usage: '0 km', owners: 0, color: '#1c1f26', featured: true, financeAvailable: true, days: 4, specs: { 'Seating': '7', 'Mileage': '15.4 kmpl', 'Drive': '4WD', 'Airbags': '6', 'Infotainment': '8-inch touchscreen' } },
  { brand: 'Mahindra', model: 'Bolero B6 (O)', category: 'car', condition: 'used', year: 2022, price: 815000, location: 'Betul', fuel: 'Diesel', power: '75 bhp', transmission: '5-speed Manual', usage: '38,400 km', owners: 1, color: '#e8e8e4', featured: true, financeAvailable: true, days: 8 },
  { brand: 'Maruti Suzuki', model: 'Swift VXi', category: 'car', condition: 'used', year: 2021, price: 545000, location: 'Chhindwara', fuel: 'Petrol', power: '89 bhp', transmission: '5-speed Manual', usage: '41,200 km', owners: 1, color: '#b3171d', featured: false, financeAvailable: true, days: 5 },
  { brand: 'Maruti Suzuki', model: 'Ertiga ZXi CNG', category: 'car', condition: 'new', year: 2026, price: 1185000, location: 'Itarsi', fuel: 'CNG', power: '87 bhp', transmission: '5-speed Manual', usage: '0 km', owners: 0, color: '#8a8f99', featured: false, financeAvailable: true, days: 14 },
  { brand: 'Hyundai', model: 'Creta SX', category: 'car', condition: 'used', year: 2023, price: 1420000, location: 'Narmadapuram', fuel: 'Petrol', power: '113 bhp', transmission: 'IVT Automatic', usage: '22,800 km', owners: 1, color: '#f2f2f0', featured: true, financeAvailable: true, days: 7 },
  { brand: 'Tata', model: 'Nexon XZ+', category: 'car', condition: 'used', year: 2022, price: 905000, location: 'Multai', fuel: 'Diesel', power: '108 bhp', transmission: '6-speed Manual', usage: '35,100 km', owners: 1, color: '#1f6fb2', featured: false, financeAvailable: true, days: 19 },
  { brand: 'Toyota', model: 'Innova Crysta 2.4 GX', category: 'car', condition: 'used', year: 2020, price: 1650000, location: 'Bawdikheda', fuel: 'Diesel', power: '148 bhp', transmission: '5-speed Manual', usage: '82,000 km', owners: 2, color: '#6b6e75', featured: false, financeAvailable: true, days: 30 },
  { brand: 'Mahindra', model: 'Thar LX Hard Top', category: 'car', condition: 'new', year: 2026, price: 1675000, location: 'Bawdikheda', fuel: 'Diesel', power: '130 bhp', transmission: '6-speed Automatic', usage: '0 km', owners: 0, color: '#7a1f1f', featured: false, financeAvailable: true, days: 11 },
  // Matador
  { brand: 'Force', model: 'Traveller 3350 (12-seater)', category: 'matador', condition: 'new', year: 2026, price: 1640000, location: 'Bawdikheda', fuel: 'Diesel', power: '115 hp', transmission: '5-speed Manual', usage: '0 km', owners: 0, color: '#f3f3f1', featured: true, financeAvailable: true, days: 6 },
  { brand: 'Tata', model: 'Winger 15-seater', category: 'matador', condition: 'used', year: 2021, price: 1050000, location: 'Chhindwara', fuel: 'Diesel', power: '98 hp', transmission: '5-speed Manual', usage: '96,000 km', owners: 1, color: '#d9dadc', featured: false, financeAvailable: true, days: 16 },
  { brand: 'Force', model: 'Trax Cruiser', category: 'matador', condition: 'used', year: 2020, price: 760000, location: 'Pandhurna', fuel: 'Diesel', power: '89 hp', transmission: '5-speed Manual', usage: '1,12,000 km', owners: 2, color: '#e9e4d6', featured: false, financeAvailable: true, days: 24 },
  // Pickup
  { brand: 'Mahindra', model: 'Bolero Pik-Up 1.7T', category: 'pickup', condition: 'new', year: 2026, price: 985000, location: 'Bawdikheda', fuel: 'Diesel', power: '75 hp', transmission: '5-speed Manual', usage: '0 km', owners: 0, color: '#f0f0ee', featured: true, financeAvailable: true, days: 3 },
  { brand: 'Tata', model: 'Yodha 2.0 Crew Cab', category: 'pickup', condition: 'used', year: 2022, price: 735000, location: 'Harda', fuel: 'Diesel', power: '98 hp', transmission: '5-speed Manual', usage: '54,000 km', owners: 1, color: '#2d6db0', featured: false, financeAvailable: true, days: 13 },
  { brand: 'Isuzu', model: 'D-Max S-CAB', category: 'pickup', condition: 'new', year: 2026, price: 1095000, location: 'Itarsi', fuel: 'Diesel', power: '78 hp', transmission: '5-speed Manual', usage: '0 km', owners: 0, color: '#9ea3a8', featured: false, financeAvailable: true, days: 17 },
  { brand: 'Tata', model: 'Intra V30', category: 'pickup', condition: 'used', year: 2023, price: 640000, location: 'Sarni', fuel: 'Diesel', power: '70 hp', transmission: '5-speed Manual', usage: '28,600 km', owners: 1, color: '#e6e7e8', featured: false, financeAvailable: true, days: 10 },
  { brand: 'Ashok Leyland', model: 'Dost+ XL', category: 'pickup', condition: 'used', year: 2021, price: 520000, location: 'Amla', fuel: 'Diesel', power: '70 hp', transmission: '5-speed Manual', usage: '61,000 km', owners: 1, color: '#c9cdd2', featured: false, financeAvailable: true, days: 28 },
  // JCB / earthmovers
  { brand: 'JCB', model: '3DX Plus', category: 'jcb', condition: 'new', year: 2026, price: 3450000, location: 'Bawdikheda', fuel: 'Diesel', power: '76 hp', transmission: '4F + 4R Synchro Shuttle', usage: '0 hrs', owners: 0, color: '#f2b31b', featured: true, financeAvailable: true, days: 5, specs: { 'Bucket capacity': '1.1 m³', 'Dig depth': '4.77 m', 'Operating weight': '7,960 kg', 'Engine': 'JCB EcoMAX', 'Warranty': '2 yrs / 3000 hrs' } },
  { brand: 'JCB', model: '3DX Xtra', category: 'jcb', condition: 'used', year: 2021, price: 2150000, location: 'Chhindwara', fuel: 'Diesel', power: '80 hp', transmission: '4F + 4R', usage: '5,800 hrs', owners: 1, color: '#efad17', featured: false, financeAvailable: true, days: 15 },
  { brand: 'Mahindra', model: 'EarthMaster SX', category: 'jcb', condition: 'used', year: 2020, price: 1680000, location: 'Betul', fuel: 'Diesel', power: '74 hp', transmission: '4F + 4R', usage: '7,200 hrs', owners: 2, color: '#d6332f', featured: false, financeAvailable: true, days: 22 },
  { brand: 'CASE', model: '770 EX Magnum', category: 'jcb', condition: 'new', year: 2026, price: 3290000, location: 'Harda', fuel: 'Diesel', power: '76 hp', transmission: '4F + 4R', usage: '0 hrs', owners: 0, color: '#e9a51a', featured: false, financeAvailable: true, days: 27 },
  // Harvesters
  { brand: 'Preet', model: '987 Combine Harvester', category: 'harvester', condition: 'new', year: 2026, price: 2750000, location: 'Harda', fuel: 'Diesel', power: '101 hp', transmission: '3F + 1R', usage: '0 hrs', owners: 0, color: '#c62a2a', featured: true, financeAvailable: true, days: 7 },
  { brand: 'Kartar', model: '4000 AC Cabin', category: 'harvester', condition: 'used', year: 2021, price: 1650000, location: 'Narmadapuram', fuel: 'Diesel', power: '110 hp', transmission: '3F + 1R', usage: '2,100 hrs', owners: 1, color: '#d94c1c', featured: false, financeAvailable: true, days: 20 },
  { brand: 'Claas', model: 'Crop Tiger 30 Terra Trac', category: 'harvester', condition: 'used', year: 2020, price: 1480000, location: 'Itarsi', fuel: 'Diesel', power: '76 hp', transmission: 'Hydrostatic', usage: '2,900 hrs', owners: 1, color: '#7cae1f', featured: false, financeAvailable: true, days: 25 },
  { brand: 'Mahindra', model: 'Arjun 605 Harvester', category: 'harvester', condition: 'new', year: 2026, price: 2380000, location: 'Bawdikheda', fuel: 'Diesel', power: '57 hp', transmission: '4F + 1R', usage: '0 hrs', owners: 0, color: '#c8262c', featured: false, financeAvailable: true, days: 29 },
];

const descFor = (s: Seed) =>
  s.condition === 'new'
    ? `Brand-new ${s.year} ${s.brand} ${s.model}, available ex-showroom at our ${s.location} yard. Comes with complete manufacturer warranty, first free services at the Lovewanshi Service Centre, RTO registration support and same-day finance assistance through our partner banks.`
    : `Well-maintained ${s.year} ${s.brand} ${s.model} with ${s.usage} on the meter and ${s.owners} previous owner${s.owners > 1 ? 's' : ''}. Our team has completed a 120-point inspection, documents are verified and the vehicle is ready for immediate transfer. Finance available for eligible buyers.`;

const defaultSpecs = (s: Seed): Record<string, string> => {
  const base: Record<string, string> = { Fuel: s.fuel, Power: s.power, Transmission: s.transmission, 'Usage': s.usage };
  if (s.condition === 'used') base['Previous owners'] = String(s.owners);
  return base;
};

export const VEHICLES: Vehicle[] = seeds.map((s, i) => {
  const { days, specs, description, status, ...rest } = s;
  return {
    ...rest,
    id: `v${String(i + 1).padStart(3, '0')}`,
    listedAt: daysAgo(days),
    status: status ?? 'available',
    description: description ?? descFor(s),
    specs: { ...defaultSpecs(s), ...(specs ?? {}) },
  };
});

export const BRANDS = Array.from(new Set(VEHICLES.map((v) => v.brand))).sort();
export const vehicleName = (v: Vehicle) => `${v.brand} ${v.model}`;
