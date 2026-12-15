// Repository interfaces — the only way components / server actions touch persistence.
import type { FacilityRow, MissRow, PatientPatch, PatientRow, ProfileRow, ReleaseRow, TopicRow, UnlockRow, VisitRow } from './rows';

export interface FacilityRepo {
  list(): Promise<FacilityRow[]>;
  byId(id: string): Promise<FacilityRow | null>;
  create(f: Omit<FacilityRow, 'id' | 'created_at'>): Promise<FacilityRow>;
}

export interface ProfileRepo {
  byId(id: string): Promise<ProfileRow | null>;
  byEmail(email: string): Promise<ProfileRow | null>;
  byCode(code: string): Promise<ProfileRow | null>;
  listCgs(facilityId: string): Promise<ProfileRow[]>;
  countCgs(): Promise<number>;
  create(p: Omit<ProfileRow, 'created_at'>): Promise<ProfileRow>;
  /** owner-requested CG account editing */
  update(id: string, patch: Partial<Pick<ProfileRow, 'display_name' | 'email' | 'phone'>>): Promise<void>;
}

export interface PatientRepo {
  listByFacility(facilityId: string): Promise<PatientRow[]>;
  listByCg(cgId: string): Promise<PatientRow[]>;
  byCode(code: string): Promise<PatientRow | null>;
  byId(id: string): Promise<PatientRow | null>;
  countAll(): Promise<number>;
  create(p: Omit<PatientRow, 'id' | 'created_at'>): Promise<PatientRow>;
  update(id: string, patch: PatientPatch): Promise<void>;
}

export type TopicWithDays = TopicRow & { days: string[] };

export interface TopicRepo {
  listByPatients(patientIds: string[]): Promise<TopicWithDays[]>;
  byId(id: string): Promise<TopicWithDays | null>;
  create(t: Omit<TopicRow, 'id' | 'created_at'>, days: string[]): Promise<TopicWithDays>;
  update(id: string, t: Pick<TopicRow, 'name' | 'rounds' | 'fields'>, days: string[]): Promise<void>;
  delete(id: string): Promise<void>;
}

export interface VisitRepo {
  listByPatients(patientIds: string[]): Promise<VisitRow[]>; // newest created first
  byId(id: string): Promise<VisitRow | null>;
  create(v: Omit<VisitRow, 'id' | 'created_at'>): Promise<VisitRow>;
  setComment(id: string, comment: string): Promise<void>;
}

/** Notification-bell read state (owner-requested; table notification_reads). */
export interface NotificationRepo {
  /** read visit ids (notification_reads) + read item keys (notification_keys) */
  readIds(profileId: string): Promise<string[]>;
  markRead(profileId: string, visitIds: string[]): Promise<void>; // idempotent
  /** CG items that are not visits: 'as:<patientId>:<ms>' (assignment), 'td:YYYY-MM-DD' (today's appointments) */
  markKeys(profileId: string, keys: string[]): Promise<void>; // idempotent
  /** 'rl:<id>' items: a patient was taken away from a CG (table cg_releases, migration 0010) */
  release(r: Omit<ReleaseRow, 'id' | 'created_at'>): Promise<void>;
  releases(cgId: string): Promise<ReleaseRow[]>;
  releaseById(id: string): Promise<ReleaseRow | null>;
}

/** owner request (migration 0014): missed-round reports and unlocks of rounds past the 3 days */
export interface MissRepo {
  listByPatients(patientIds: string[]): Promise<MissRow[]>;
  byId(id: string): Promise<MissRow | null>;
  create(r: Omit<MissRow, 'id' | 'created_at'>): Promise<MissRow>;
  unlocks(patientIds: string[]): Promise<UnlockRow[]>;
  unlockById(id: string): Promise<UnlockRow | null>;
  /** insert, or replace the row of the same patient / day / round */
  saveUnlock(u: Omit<UnlockRow, 'id' | 'created_at'>): Promise<void>;
}

export interface FileStore {
  put(path: string, bytes: Uint8Array, contentType: string): Promise<string>;
  url(path: string): Promise<string>;
  /** the file's bytes (served by /api/vfile with a stable, browser-cacheable URL), null if missing */
  get(path: string): Promise<{ bytes: Uint8Array; type: string } | null>;
  /** owner request (automatic clean-up): every stored visit file with its size in bytes */
  list(): Promise<{ path: string; size: number }[]>;
  remove(paths: string[]): Promise<void>;
}

/** owner request: photos a รพ.สต. shows in the slide banner of its home page (stored per facility). */
export interface PhotoStore {
  /** file names, oldest first (shown through /api/photo/<name>, a stable URL the browser keeps) */
  list(facilityId: string): Promise<string[]>;
  get(facilityId: string, name: string): Promise<{ bytes: Uint8Array; type: string } | null>;
  put(facilityId: string, name: string, bytes: Uint8Array, contentType: string): Promise<void>;
  remove(facilityId: string, name: string): Promise<void>;
}

export interface Repos {
  photos: PhotoStore;
  facilities: FacilityRepo;
  profiles: ProfileRepo;
  patients: PatientRepo;
  topics: TopicRepo;
  visits: VisitRepo;
  notifications: NotificationRepo;
  misses: MissRepo;
  files: FileStore;
}

export class NotImplemented extends Error {
  constructor(what: string) {
    super(`NotImplemented: ${what}`);
  }
}
