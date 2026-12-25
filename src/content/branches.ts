import { branchSchema, type Branch } from './schemas';

/** Demo branches. Coordinates are neighbourhood centres, never a shop address. */
const weekdayHours = [
  { days: 'Mon–Sat', open: '09:00', close: '19:00' },
  { days: 'Sun', open: '11:00', close: '17:00' },
];

export const branches: Branch[] = branchSchema.array().parse([
  {
    source: 'demo',
    slug: 'bole',
    name: 'Tidwood Bole',
    theme: 'dining',
    area: 'Bole',
    address: 'Bole, Addis Ababa',
    coordinates: { lat: 8.996, lng: 38.787 },
    hours: weekdayHours,
  },
  {
    source: 'demo',
    slug: 'kazanchis',
    name: 'Tidwood Kazanchis',
    theme: 'living',
    area: 'Kazanchis',
    address: 'Kazanchis, Addis Ababa',
    coordinates: { lat: 9.018, lng: 38.764 },
    hours: weekdayHours,
  },
  {
    source: 'demo',
    slug: 'old-airport',
    name: 'Tidwood Old Airport',
    theme: 'bedroom',
    area: 'Old Airport',
    address: 'Old Airport, Addis Ababa',
    coordinates: { lat: 8.989, lng: 38.734 },
    hours: weekdayHours,
  },
  {
    source: 'demo',
    slug: 'piassa',
    name: 'Tidwood Piassa',
    theme: 'office',
    area: 'Piassa',
    address: 'Piassa, Addis Ababa',
    coordinates: { lat: 9.036, lng: 38.751 },
    hours: [
      { days: 'Mon–Fri', open: '08:30', close: '18:30' },
      { days: 'Sat', open: '09:00', close: '15:00' },
    ],
  },
]);
