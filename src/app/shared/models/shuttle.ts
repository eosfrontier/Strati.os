export interface ShuttleStatusOption {
  code: string;
  name: string;
  operable: string;
  defaultState: string;
}

export const SHUTTLE_STATUS_OPTIONS: ShuttleStatusOption[] = [
  { code: '0', name: 'Ready', operable: '1', defaultState: 'Fully operational' },
  { code: '1', name: 'Maintenance', operable: '0', defaultState: 'Under maintenance' },
  { code: '2', name: 'On Mission', operable: '1', defaultState: 'Fully operational' },
  { code: '3', name: 'Damaged', operable: '0', defaultState: 'Damaged - needs repair' },
  { code: '4', name: 'Grounded', operable: '0', defaultState: 'Out of service' }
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
