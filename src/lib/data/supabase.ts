// Supabase repository adapter. Reads/writes go through the signed-in user's client (RLS applies);
// global counters (codes) use the service-role client because codes must be unique across facilities.
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Repos, TopicWithDays } from './repos';
import type { FacilityRow, MissRow, PatientRow, ProfileRow, ReleaseRow, TopicRow, UnlockRow, VisitRow } from './rows';

const BUCKET = 'visit-files';
const PHOTO_BUCKET = 'facility-photos';

function must<T>(r: { data: T | null; error: { message: string } | null }): T {
  if (r.error) throw new Error(r.error.message);
  return r.data as T;
}

type TopicJoin = TopicRow & { topic_days: { day: string }[] };
const toTopic = (t: TopicJoin): TopicWithDays => {
  const { topic_days, ...rest } = t;
  return { ...rest, days: (topic_days || []).map((d) => d.day).sort() };
};

export function supabaseRepos(db: SupabaseClient, admin: SupabaseClient): Repos {
  // owner request: facility banner photos. Private bucket reached only with the service-role client; the
  // permission check (hosp, own facility) is done in code (ops.ts) — no storage policy grants users access.
  const photos = () => admin.storage.from(PHOTO_BUCKET);
  // Storage changes send no Realtime event: re-save the facility row unchanged so other devices (LiveSync,
  // watching 'facilities') reload their data and see the new photo list, like after any other change.
  const announce = async (fid: string) => {
    const f = await admin.from('facilities').select('name').eq('id', fid).maybeSingle();
    if (f.data) await admin.from('facilities').update({ name: f.data.name }).eq('id', fid);
  };
  return {
    photos: {
      async list(fid) {
        const r = await photos().list(fid, { limit: 100, sortBy: { column: 'name', order: 'asc' } });
        if (r.error) return /not found/i.test(r.error.message) ? [] : Promise.reject(new Error(r.error.message));
        return (r.data || []).map((o) => o.name).filter((n) => n && !n.startsWith('.'));
      },
      async get(fid, name) {
        const r = await photos().download(`${fid}/${name}`);
        if (r.error || !r.data) return null;
        return { bytes: new Uint8Array(await r.data.arrayBuffer()), type: r.data.type || 'image/jpeg' };
      },
      async put(fid, name, bytes, contentType) {
        const up = () => photos().upload(`${fid}/${name}`, bytes, { contentType, upsert: false });
        let r = await up();
        if (r.error && /bucket not found/i.test(r.error.message)) {
          await admin.storage.createBucket(PHOTO_BUCKET, { public: false });
          r = await up();
        }
        if (r.error) throw new Error(r.error.message);
        await announce(fid);
      },
      async remove(fid, name) {
        const r = await photos().remove([`${fid}/${name}`]);
        if (r.error) throw new Error(r.error.message);
        await announce(fid);
      },
    },
    facilities: {
      async list() {
        return must(await db.from('facilities').select('*').order('code')) as FacilityRow[];
      },
      async byId(id) {
        return must(await db.from('facilities').select('*').eq('id', id).maybeSingle()) as FacilityRow | null;
      },
      async create(f) {
        return must(await db.from('facilities').insert(f).select('*').single()) as FacilityRow;
      },
    },
    profiles: {
      async byId(id) {
        return must(await db.from('profiles').select('*').eq('id', id).maybeSingle()) as ProfileRow | null;
      },
      async byEmail(email) {
        return must(await admin.from('profiles').select('*').ilike('email', email).maybeSingle()) as ProfileRow | null;
      },
      async byCode(code) {
        return must(await admin.from('profiles').select('*').eq('code', code).maybeSingle()) as ProfileRow | null;
      },
      async listCgs(fid) {
        return must(await db.from('profiles').select('*').eq('role', 'cg').eq('facility_id', fid).order('code')) as ProfileRow[];
      },
      async countCgs() {
        const r = await admin.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'cg');
        if (r.error) throw new Error(r.error.message);
        return r.count ?? 0;
      },
      async create(p) {
        return must(await admin.from('profiles').insert(p).select('*').single()) as ProfileRow;
      },
      async update(id, patch) {
        // through the user's client: RLS (prof_hosp_cg) limits it to CGs of the caller's facility
        const r = must(await db.from('profiles').update(patch).eq('id', id).select('id')) as { id: string }[];
        if (!r.length) throw new Error('not allowed');
      },
    },
    patients: {
      async listByFacility(fid) {
        return must(await db.from('patients').select('*').eq('facility_id', fid).order('code')) as PatientRow[];
      },
      async listByCg(cgId) {
        return must(await db.from('patients').select('*').eq('assigned_cg_id', cgId).order('code')) as PatientRow[];
      },
      async byCode(code) {
        return must(await db.from('patients').select('*').eq('code', code).maybeSingle()) as PatientRow | null;
      },
      async byId(id) {
        return must(await db.from('patients').select('*').eq('id', id).maybeSingle()) as PatientRow | null;
      },
      async countAll() {
        const r = await admin.from('patients').select('id', { count: 'exact', head: true });
        if (r.error) throw new Error(r.error.message);
        return r.count ?? 0;
      },
      async create(p) {
        return must(await db.from('patients').insert(p).select('*').single()) as PatientRow;
      },
      async update(id, patch) {
        const r = await db.from('patients').update(patch).eq('id', id).select('id');
        // migration 0008 not applied yet: the column is unknown → save without it (no assignment notification)
        if (r.error && /assigned_at|schedule_changed_at/.test(r.error.message)) {
          const { assigned_at: _a, schedule_changed_at: _s, ...rest } = patch;
          void _a;
          void _s;
          if (Object.keys(rest).length) must(await db.from('patients').update(rest).eq('id', id).select('id'));
          return;
        }
        // migration 0012 not applied yet: save without the new columns when they are empty, else say what to run
        const NEW = ['house_no', 'moo', 'village', 'caregiver_age'] as const;
        if (r.error && NEW.some((k) => r.error!.message.includes(k))) {
          if (NEW.some((k) => patch[k]))
            throw new Error('ฐานข้อมูลยังไม่มีช่อง บ้านเลขที่/หมู่/บ้าน/อายุผู้ดูแล — รัน supabase/migrations/0012_patient_extra.sql ก่อน');
          const rest = { ...patch };
          NEW.forEach((k) => delete rest[k]);
          if (Object.keys(rest).length) must(await db.from('patients').update(rest).eq('id', id).select('id'));
          return;
        }
        // migration 0013 not applied yet: save without the map position when it is empty, else say what to run
        if (r.error && r.error.message.includes('home_loc')) {
          if (patch.home_loc) throw new Error('ฐานข้อมูลยังไม่มีช่องตำแหน่งบ้าน — รัน supabase/migrations/0013_patient_home_loc.sql ก่อน');
          const { home_loc: _h, ...rest } = patch;
          void _h;
          return this.update(id, rest);
        }
        must(r);
      },
    },
    topics: {
      async listByPatients(ids) {
        if (!ids.length) return [];
        const rows = must(await db.from('topics').select('*, topic_days(day)').in('patient_id', ids).order('position')) as TopicJoin[];
        return rows.map(toTopic);
      },
      async byId(id) {
        const r = must(await db.from('topics').select('*, topic_days(day)').eq('id', id).maybeSingle()) as TopicJoin | null;
        return r ? toTopic(r) : null;
      },
      async create(t, days) {
        const row = must(await db.from('topics').insert(t).select('*').single()) as TopicRow;
        if (days.length)
          must(
            await db
              .from('topic_days')
              .insert(days.map((day) => ({ topic_id: row.id, day })))
              .select('day'),
          );
        return { ...row, days: [...days].sort() };
      },
      async update(id, t, days) {
        must(await db.from('topics').update(t).eq('id', id).select('id'));
        must(await db.from('topic_days').delete().eq('topic_id', id).select('day'));
        if (days.length)
          must(
            await db
              .from('topic_days')
              .insert(days.map((day) => ({ topic_id: id, day })))
              .select('day'),
          );
      },
      async delete(id) {
        must(await db.from('topics').delete().eq('id', id).select('id'));
      },
    },
    visits: {
      async listByPatients(ids) {
        if (!ids.length) return [];
        return must(await db.from('visits').select('*').in('patient_id', ids).order('created_at', { ascending: false })) as VisitRow[];
      },
      async byId(id) {
        return must(await db.from('visits').select('*').eq('id', id).maybeSingle()) as VisitRow | null;
      },
      async create(v) {
        return must(await db.from('visits').insert(v).select('*').single()) as VisitRow;
      },
      async setComment(id, comment) {
        must(await db.from('visits').update({ comment }).eq('id', id).select('id'));
      },
    },
    // owner request (migration 0014): missed-round reports / unlocks. Reading tolerates the tables not existing yet
    // (migration not applied): the app then simply shows no reports.
    misses: {
      async listByPatients(ids) {
        if (!ids.length) return [];
        const r = await db.from('missed_reports').select('*').in('patient_id', ids).limit(5000);
        return r.error ? [] : (r.data as MissRow[]);
      },
      async byId(id) {
        return must(await db.from('missed_reports').select('*').eq('id', id).maybeSingle()) as MissRow | null;
      },
      async create(r) {
        return must(await db.from('missed_reports').insert(r).select('*').single()) as MissRow;
      },
      async unlocks(ids) {
        if (!ids.length) return [];
        const r = await db.from('visit_unlocks').select('*').in('patient_id', ids).limit(5000);
        return r.error ? [] : (r.data as UnlockRow[]);
      },
      async unlockById(id) {
        return must(await db.from('visit_unlocks').select('*').eq('id', id).maybeSingle()) as UnlockRow | null;
      },
      async saveUnlock(u) {
        must(await db.from('visit_unlocks').upsert(u, { onConflict: 'patient_id,day,round' }).select('id'));
      },
    },
    notifications: {
      async readIds(profileId) {
        // tolerate missing tables (0005/0006 or 0008/0009 not applied yet): the bell then simply shows nothing as read
        const [r, k] = await Promise.all([
          db.from('notification_reads').select('visit_id').eq('profile_id', profileId).limit(5000),
          db.from('notification_keys').select('key').eq('profile_id', profileId).limit(5000),
        ]);
        return [
          ...(r.error ? [] : (r.data as { visit_id: string }[]).map((x) => x.visit_id)),
          ...(k.error ? [] : (k.data as { key: string }[]).map((x) => x.key)),
        ];
      },
      async markKeys(profileId, keys) {
        if (!keys.length) return;
        const rows = keys.map((key) => ({ profile_id: profileId, key }));
        must(await db.from('notification_keys').upsert(rows, { onConflict: 'profile_id,key', ignoreDuplicates: true }).select('key'));
      },
      async release(r) {
        const x = await db.from('cg_releases').insert(r);
        // migration 0010 not applied yet: the move itself already succeeded, only the notice is skipped
        if (x.error) console.error('[cg_releases] insert failed:', x.error.message);
      },
      async releases(cgId) {
        const since = new Date(Date.now() - 30 * 86_400_000).toISOString();
        const r = await db
          .from('cg_releases')
          .select('*')
          .eq('cg_id', cgId)
          .gte('created_at', since)
          .order('created_at', { ascending: false })
          .limit(50);
        return r.error ? [] : (r.data as ReleaseRow[]);
      },
      async releaseById(id) {
        const r = await db.from('cg_releases').select('*').eq('id', id).maybeSingle();
        return r.error ? null : (r.data as ReleaseRow | null);
      },
      async markRead(profileId, visitIds) {
        if (!visitIds.length) return;
        const rows = visitIds.map((visit_id) => ({ profile_id: profileId, visit_id }));
        must(
          await db
            .from('notification_reads')
            .upsert(rows, { onConflict: 'profile_id,visit_id', ignoreDuplicates: true })
            .select('visit_id'),
        );
      },
    },
    files: {
      async put(path, bytes, contentType) {
        const r = await db.storage.from(BUCKET).upload(path, bytes, { contentType, upsert: false });
        if (r.error) throw new Error(r.error.message);
        return path;
      },
      async url(path) {
        const r = await db.storage.from(BUCKET).createSignedUrl(path, 3600);
        return r.data?.signedUrl ?? '';
      },
      async get(path) {
        // the signed-in user's client: storage RLS applies on top of the check in ops.readVisitFile
        const r = await db.storage.from(BUCKET).download(path);
        if (r.error || !r.data) return null;
        return { bytes: new Uint8Array(await r.data.arrayBuffer()), type: r.data.type || 'application/octet-stream' };
      },
      // owner request (automatic clean-up, run by the daily job): service-role client, objects are '{patient}/{file}'
      async list() {
        const B = admin.storage.from(BUCKET);
        const all = async (prefix: string) => {
          const out: { name: string; id: string | null; metadata: { size?: number } | null }[] = [];
          for (let offset = 0; ; offset += 1000) {
            const r = await B.list(prefix, { limit: 1000, offset });
            if (r.error) throw new Error(r.error.message);
            out.push(...(r.data as typeof out));
            if (r.data.length < 1000) return out;
          }
        };
        const files: { path: string; size: number }[] = [];
        for (const d of await all('')) {
          if (d.id) continue; // not a folder
          for (const f of await all(d.name)) if (f.id) files.push({ path: `${d.name}/${f.name}`, size: f.metadata?.size ?? 0 });
        }
        return files;
      },
      async remove(paths) {
        for (let i = 0; i < paths.length; i += 100) {
          const r = await admin.storage.from(BUCKET).remove(paths.slice(i, i + 100));
          if (r.error) throw new Error(r.error.message);
        }
      },
    },
  };
}
