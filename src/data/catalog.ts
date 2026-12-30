import type { Vehicle, VehicleCategory } from '@/types';

export const CATEGORIES: { id: VehicleCategory; en: string; hi: string; blurb: string }[] = [
  { id: 'tractor', en: 'Tractors', hi: 'ट्रैक्टर', blurb: 'Mahindra, Swaraj, John Deere & more' },
  { id: 'car', en: 'Cars / Four-wheelers', hi: 'कार / चार पहिया', blurb: 'SUVs, sedans & family MPVs' },
  { id: 'matador', en: 'Matador', hi: 'मेटाडोर', blurb: 'Passenger vans & travellers' },
  { id: 'pickup', en: 'Loading Vehicles', hi: 'लोडिंग वाहन', blurb: 'Load carriers for every route' },
  { id: 'jcb', en: 'JCB', hi: 'जेसीबी', blurb: 'Backhoe loaders & earthmovers' },
  { id: 'harvester', en: 'Harvesters', hi: 'हार्वेस्टर', blurb: 'Combine harvesters for every crop' },
];

/** Fuel choices when a vehicle is added; a vehicle saved with another fuel keeps it. */
export const FUELS: readonly string[] = ['Diesel', 'Petrol', 'CNG'];
export const PETROL_CNG = 'Petrol + CNG';
/** Cars can also run on both petrol and CNG. */
export const fuelsFor = (category: string): readonly string[] => (category === 'car' ? [...FUELS, PETROL_CNG] : FUELS);
/** Does a vehicle match this fuel? A petrol + CNG car is found under Petrol, under CNG and under its own name. */
export const runsOn = (fuel: string, wanted: string) => fuel === wanted || fuel.split(' + ').includes(wanted);

/** Suggested while somebody types a village or town; any other place can be typed. Only the two places of the business address. */
export const LOCATIONS: readonly string[] = ['Bawdikheda', 'Pachore'];
/** The suggestions together with the places already used in the given records. */
export const placesIn = (rows: { location?: string }[], extra: readonly string[] = LOCATIONS) => [...new Set([...extra, ...rows.map((r) => r.location?.trim() ?? '')])].filter(Boolean);

export const vehicleName = (v: Vehicle) => `${v.brand} ${v.model}`;
