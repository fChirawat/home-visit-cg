// In-process repository adapter seeded from SEED. Used by tests/parity and DATA_BACKEND=memory.
import { randomUUID } from 'node:crypto';
import type { FileStore, Repos, TopicWithDays } from './repos';
import type { FacilityRow, MissRow, PatientRow, ProfileRow, ReleaseRow, TopicDayRow, TopicRow, UnlockRow, VisitRow } from './rows';
import { SEED } from './seed';

type Store = {
  facilities: FacilityRow[];
  profiles: ProfileRow[];
  patients: PatientRow[];
  topics: TopicRow[];
  topicDays: TopicDayRow[];
  visits: VisitRow[];
  files: Map<string, { bytes: Uint8Array; type: string }>;
  passwords: Map<string, string>; // profile id -> password
  reads: { profile_id: string; visit_id: string }[]; // notification bell read state
  keyReads: { profile_id: string; key: string }[]; // read state of non-visit bell items (CG notifications)
  releases: ReleaseRow[]; // patients taken away from a CG (CG notification)
  misses: MissRow[]; // owner request: missed-round reports
  unlocks: UnlockRow[]; // owner request: rounds unlocked past the 3 days
  linkTokens: Map<string, string>; // set-password link token -> profile id (memory stand-in for e-mail links)
  outbox: { email: string; type: 'invite' | 'recovery'; link: string }[]; // "sent" e-mails (tests)
};

const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));

function fresh(): Store {
  const s = clone(SEED);
  const now = new Date().toISOString();
  return {
    facilities: s.facilities.map((f) => ({ created_at: now, ...f })),
    profiles: s.profiles.map((p) => ({ status: 'active', created_at: now, ...p })),
    patients: s.patients.map((p) => ({ created_at: now, ...p })),
    topics: s.topics.map((t) => ({ created_at: now, ...t })),
    topicDays: s.topicDays,
    visits: s.visits,
    files: new Map(),
    passwords: new Map(s.profiles.map((p) => [p.id, s.demoPassword])),
    reads: [],
    keyReads: [],
    releases: [],
    misses: [],
    unlocks: [],
    linkTokens: new Map(),
    outbox: [],
  };
}

const G = globalThis as unknown as { __hvStore?: Store };
export const memStore = (): Store => (G.__hvStore ??= fresh());
export const resetMemStore = () => {
  G.__hvStore = fresh();
};

const withDays = (s: Store, t: TopicRow): TopicWithDays => ({
  ...clone(t),
  days: s.topicDays.filter((d) => d.topic_id === t.id).map((d) => d.day).sort(),
});

const byCreatedDesc = (a: VisitRow, b: VisitRow) => (a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : 0);

export function memoryRepos(): Repos {
  const S = memStore;
  const files: FileStore = {
    async put(path, bytes, type) {
      S().files.set(path, { bytes, type });
      return path;
    },
    async url(path) {
      const f = S().files.get(path);
      return f ? `data:${f.type};base64,${Buffer.from(f.bytes).toString('base64')}` : '';
    },
    async get(path) {
      const f = S().files.get(path);
      return f ? { bytes: f.bytes, type: f.type } : null;
    },
    async list() {
      return [...S().files.entries()]
        .filter(([k]) => !k.startsWith('facility-photos/'))
        .map(([path, f]) => ({ path, size: f.bytes.length }));
    },
    async remove(paths) {
      for (const p of paths) S().files.delete(p);
    },
  };
  const fp = (fid: string) => `facility-photos/${fid}/`;
  return {
    photos: {
      async list(fid) {
        return [...S().files.keys()].sort().filter((k) => k.startsWith(fp(fid))).map((k) => k.slice(fp(fid).length));
      },
      async get(fid, name) {
        const f = S().files.get(fp(fid) + name);
        return f ? { bytes: f.bytes, type: f.type } : null;
      },
      async put(fid, name, bytes, type) {
        S().files.set(fp(fid) + name, { bytes, type });
      },
      async remove(fid, name) {
        S().files.delete(fp(fid) + name);
      },
    },
    facilities: {
      async list() {
        return clone(S().facilities);
      },
      async byId(id) {
        return clone(S().facilities.find((f) => f.id === id) ?? null);
      },
      async create(f) {
        const row: FacilityRow = { id: randomUUID(), created_at: new Date().toISOString(), ...f };
        S().facilities.push(row);
        return clone(row);
      },
    },
    profiles: {
      async byId(id) {
        return clone(S().profiles.find((p) => p.id === id) ?? null);
      },
      async byEmail(email) {
        return clone(S().profiles.find((p) => p.email.toLowerCase() === email.toLowerCase()) ?? null);
      },
      async byCode(code) {
        return clone(S().profiles.find((p) => p.code === code) ?? null);
      },
      async listCgs(facilityId) {
        return clone(S().profiles.filter((p) => p.role === 'cg' && p.facility_id === facilityId));
      },
      async countCgs() {
        return S().profiles.filter((p) => p.role === 'cg').length;
      },
      async create(p) {
        const row: ProfileRow = { status: 'active', created_at: new Date().toISOString(), ...p };
        S().profiles.push(row);
        return clone(row);
      },
      async update(id, patch) {
        const p = S().profiles.find((x) => x.id === id);
        if (p) Object.assign(p, patch);
      },
    },
    patients: {
      async listByFacility(fid) {
        return clone(S().patients.filter((p) => p.facility_id === fid));
      },
      async listByCg(cgId) {
        return clone(S().patients.filter((p) => p.assigned_cg_id === cgId));
      },
      async byCode(code) {
        return clone(S().patients.find((p) => p.code === code) ?? null);
      },
      async byId(id) {
        return clone(S().patients.find((p) => p.id === id) ?? null);
      },
      async countAll() {
        return S().patients.length;
      },
      async create(p) {
        const row: PatientRow = { id: randomUUID(), created_at: new Date().toISOString(), ...p };
        S().patients.push(row);
        return clone(row);
      },
      async update(id, patch) {
        const p = S().patients.find((x) => x.id === id);
        if (p) Object.assign(p, clone(patch));
      },
    },
    topics: {
      async listByPatients(ids) {
        const s = S();
        return s.topics
          .filter((t) => ids.includes(t.patient_id))
          .sort((a, b) => a.position - b.position)
          .map((t) => withDays(s, t));
      },
      async byId(id) {
        const s = S(),
          t = s.topics.find((x) => x.id === id);
        return t ? withDays(s, t) : null;
      },
      async create(t, days) {
        const s = S(),
          row: TopicRow = { id: randomUUID(), created_at: new Date().toISOString(), ...clone(t) };
        s.topics.push(row);
        days.forEach((d) => s.topicDays.push({ topic_id: row.id, day: d }));
        return withDays(s, row);
      },
      async update(id, t, days) {
        const s = S(),
          row = s.topics.find((x) => x.id === id);
        if (!row) return;
        Object.assign(row, clone(t));
        s.topicDays = s.topicDays.filter((d) => d.topic_id !== id);
        days.forEach((d) => s.topicDays.push({ topic_id: id, day: d }));
      },
      async delete(id) {
        const s = S();
        s.topics = s.topics.filter((t) => t.id !== id);
        s.topicDays = s.topicDays.filter((d) => d.topic_id !== id);
      },
    },
    visits: {
      async listByPatients(ids) {
        return clone(S().visits.filter((v) => ids.includes(v.patient_id)).sort(byCreatedDesc));
      },
      async byId(id) {
        return clone(S().visits.find((v) => v.id === id) ?? null);
      },
      async create(v) {
        const last = Math.max(0, ...S().visits.map((x) => Date.parse(x.created_at)));
        const row: VisitRow = { id: randomUUID(), created_at: new Date(Math.max(Date.now(), last + 1)).toISOString(), ...clone(v) };
        S().visits.push(row);
        return clone(row);
      },
      async setComment(id, comment) {
        const v = S().visits.find((x) => x.id === id);
        if (v) v.comment = comment;
      },
    },
    notifications: {
      async readIds(profileId) {
        const s = S();
        return [...s.reads.filter((r) => r.profile_id === profileId).map((r) => r.visit_id), ...s.keyReads.filter((r) => r.profile_id === profileId).map((r) => r.key)];
      },
      async markKeys(profileId, keys) {
        const s = S();
        for (const key of keys) if (!s.keyReads.some((r) => r.profile_id === profileId && r.key === key)) s.keyReads.push({ profile_id: profileId, key });
      },
      async release(r) {
        S().releases.push({ ...r, id: randomUUID(), created_at: new Date().toISOString() });
      },
      async releases(cgId) {
        return clone(S().releases.filter((r) => r.cg_id === cgId));
      },
      async releaseById(id) {
        const r = S().releases.find((x) => x.id === id);
        return r ? clone(r) : null;
      },
      async markRead(profileId, visitIds) {
        const s = S();
        for (const visit_id of visitIds)
          if (!s.reads.some((r) => r.profile_id === profileId && r.visit_id === visit_id)) s.reads.push({ profile_id: profileId, visit_id });
      },
    },
    misses: {
      async listByPatients(ids) {
        return clone(S().misses.filter((r) => ids.includes(r.patient_id)));
      },
      async byId(id) {
        return clone(S().misses.find((r) => r.id === id) ?? null);
      },
      async create(r) {
        const s = S();
        if (s.misses.some((x) => x.patient_id === r.patient_id && x.day === r.day && x.round === r.round)) throw new Error('duplicate key');
        const row: MissRow = { ...clone(r), id: randomUUID(), created_at: new Date().toISOString() };
        s.misses.push(row);
        return clone(row);
      },
      async unlocks(ids) {
        return clone(S().unlocks.filter((u) => ids.includes(u.patient_id)));
      },
      async unlockById(id) {
        return clone(S().unlocks.find((u) => u.id === id) ?? null);
      },
      async saveUnlock(u) {
        const s = S();
        const i = s.unlocks.findIndex((x) => x.patient_id === u.patient_id && x.day === u.day && x.round === u.round);
        if (i >= 0) s.unlocks[i] = { ...s.unlocks[i], ...clone(u) };
        else s.unlocks.push({ ...clone(u), id: randomUUID(), created_at: new Date().toISOString() });
      },
    },
    files,
  };
}

