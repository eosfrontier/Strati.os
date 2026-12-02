export const SHUTTLE_SERIAL_NUMBER_MAX_LENGTH = 10;

// Assignable statuses for POST/PUT ('Deleted' / -999 is rejected by Orthanc; use DELETE instead).
export const SHUTTLE_STATUS_OPTIONS: string[] = [
  'Ready',
  'Prep',
  'On Mission',
  'Returned from Mission',
  'In-Repair',
  'Missing'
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
