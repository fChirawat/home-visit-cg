// Database row shapes (snake_case, mirrors supabase/migrations/0001_init.sql).
import type { Answer, Field } from '@/lib/domain/types';

export type FacilityRow = { id: string; code: string; name: string; email: string; status: string; created_at?: string };
export type ProfileRow = {
  id: string;
  role: 'admin' | 'hosp' | 'cg';
  facility_id: string | null;
  code: string | null;
  display_name: string;
  email: string;
  phone?: string; // owner-requested (migration 0007); CG phone number, '' when unknown
  status?: string;
  created_at?: string;
};
export type PatientRow = {
  id: string;
  code: string;
  facility_id: string;
  name: string;
  phone: string;
  address: string;
  age: string;
  sex: string;
  citizen_id: string;
  level_group: string;
  disease: string;
  relative_name: string;
  relative_relation: string;
  relative_phone: string;
  symptom: string;
  // owner-requested (migration 0012): for the PDF header / record-form header
  house_no?: string;
  moo?: string;
  village?: string;
  caregiver_age?: string;
  home_loc?: string; // owner request (migration 0013): "lat, lng" picked on the map
  assignee_type: 'cg' | 'hosp' | null;
  assigned_cg_id: string | null;
  assigned_at?: string | null; // owner-requested CG notification (migration 0008): when the current CG was assigned
  schedule_changed_at?: string | null; // (0008) when a topic of the CG-assigned patient was added/edited/deleted
  created_at?: string;
};
export type TopicRow = {
  id: string;
  patient_id: string;
  position: number;
  name: string;
  rounds: string;
  fields: Field[];
  created_at?: string;
};
/** owner-requested (migration 0010): a patient was taken away from a CG */
export type ReleaseRow = {
  id: string;
  cg_id: string;
  facility_id: string;
  patient_code: string;
  patient_name: string;
  to_name: string;
  created_at: string;
};
export type TopicDayRow = { topic_id: string; day: string };
export type Legacy = { bp: string; hr: string; tp: string; sy: string; ac: string; nt: string; ev: number };
export type VisitRow = {
  id: string;
  patient_id: string;
  recorded_by_type: 'cg' | 'hosp';
  recorded_by: string | null;
  visited_at: string;
  round: string | null;
  status: string;
  answers: Answer[] | null;
  legacy: Legacy | null;
  comment: string;
  created_at: string;
  /** owner request (migration 0014): recorded late, after a missed-round report */
  late?: boolean;
};
/** owner request (migration 0014): why a scheduled round was not visited */
export type MissRow = {
  id: string;
  patient_id: string;
  day: string; // YYYY-MM-DD
  round: string;
  reason: string;
  note: string;
  gps: string;
  reported_by: string | null;
  reported_by_type: 'cg' | 'hosp';
  created_at: string;
};
/** owner request (migration 0014): a round unlocked by the รพ.สต. past the 3 days */
export type UnlockRow = {
  id: string;
  patient_id: string;
  day: string;
  round: string;
  status: 'pending' | 'approved' | 'denied';
  requested_by: string | null;
  requested_at: string | null;
  note: string;
  decided_by: string | null;
  decided_at: string | null;
  until: string | null;
  created_at?: string;
};

export type SeedData = {
  facilities: FacilityRow[];
  profiles: ProfileRow[];
  patients: PatientRow[];
  topics: TopicRow[];
  topicDays: TopicDayRow[];
  visits: VisitRow[];
  demoPassword: string;
};

export type PatientPatch = Partial<
  Pick<
    PatientRow,
    | 'name'
    | 'phone'
    | 'address'
    | 'age'
    | 'sex'
    | 'citizen_id'
    | 'level_group'
    | 'disease'
    | 'relative_name'
    | 'relative_relation'
    | 'relative_phone'
    | 'symptom'
    | 'house_no'
    | 'moo'
    | 'village'
    | 'caregiver_age'
    | 'home_loc'
    | 'assignee_type'
    | 'assigned_cg_id'
    | 'assigned_at'
    | 'schedule_changed_at'
  >
>;
