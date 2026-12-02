export interface ShuttleStatusOption {
  code: string;
  name: string;
}

export const SHUTTLE_STATUS_OPTIONS: ShuttleStatusOption[] = [
  { code: '0', name: 'Ready' },
  { code: '1', name: 'Prep' },
  { code: '2', name: 'On Mission' },
  { code: '3', name: 'Returned from Mission' },
  { code: '4', name: 'In-Repair' },
  { code: '5', name: 'Missing' },
  { code: '6', name: 'Deleted' }
];

export const SHUTTLE_STATE_OPTIONS: string[] = [
  'Fully operational',
  'Light Damage (Can still fly)',
  'Requires post-mission checkup',
  'Requires refueling',
  'Moderate Damage (Quick Fix) (1 hour)',
  'Severe Damage (Extensive Repairs) (1 day)',
  'Critical Damage (Full Rework) (3 Days)',
  'Undergoing modification',
  'Undergoing repairs',
  'Destroyed'
];

export const FLYABLE_SHUTTLE_STATES: string[] = [
  'Fully operational',
  'Light Damage (Can still fly)'
];

export interface ShuttleClass {
  id: number | string;
  name: string;
  type: string;
  capacity: number | string;
  armor: string | null;
  required_skill: string | null;
  required_skill_id: number | string | null;
}

export class Shuttle {
  id: string;
  name: string;
  serial_number: string;
  class: string;
  class_id?: string;
  type?: string;
  capacity?: string;
  armor?: string | null;
  base?: string;
  state?: string;
  operable?: string;
  status_name?: string;
  status?: string;
  assigned_to_name?: string;
  assigned_to_id?: string;
  required_skill?: string;
  required_skill_id?: string;
}
