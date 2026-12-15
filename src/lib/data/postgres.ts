// Self-hosted PostgreSQL adapter — documented STUB (see README "Migration to self-hosted PostgreSQL").
// TODO(postgres): implement each repository with `pg` (or drizzle) against the same schema in supabase/migrations/0001_init.sql.
// TODO(postgres): enforce the permission matrix in server actions only (RLS from 0002_rls.sql does not exist there).
// TODO(postgres): FileStore -> S3/MinIO/local disk.
import { NotImplemented, type Repos } from './repos';

const stub = (name: string) =>
  new Proxy(
    {},
    {
      get: (_t, k) => () => {
        throw new NotImplemented(`postgres.${name}.${String(k)}`);
      },
    },
  );

export function postgresRepos(): Repos {
  return {
    facilities: stub('facilities') as Repos['facilities'],
    profiles: stub('profiles') as Repos['profiles'],
    patients: stub('patients') as Repos['patients'],
    topics: stub('topics') as Repos['topics'],
    visits: stub('visits') as Repos['visits'],
    notifications: stub('notifications') as Repos['notifications'],
    misses: stub('misses') as Repos['misses'],
    files: stub('files') as Repos['files'],
    photos: stub('photos') as Repos['photos'],
  };
}
