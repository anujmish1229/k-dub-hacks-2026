// Tables for the field office. Plain SQL that runs the same on Postgres 14+ and PGlite.
// Dates are ISO text ('2026-11-29'); times are timestamptz; lists and small records are jsonb.
export const SCHEMA = /* sql */ `
create table if not exists users (
  id          text primary key,
  name        text not null,
  role        text not null check (role in ('coordinator', 'crew', 'resident')),
  org         text not null default '',
  community   text not null default '',
  phone       text not null default '',
  active      boolean not null default true,
  demo        boolean not null default false,
  code_hash   text,
  created_at  timestamptz not null default now()
);

create table if not exists sessions (
  token       text primary key,
  user_id     text not null references users(id) on delete cascade,
  expires_at  timestamptz not null
);

-- field crew: rangers, the ASADA's operator, brigades
create table if not exists crew (
  user_id     text primary key references users(id) on delete cascade,
  title       text not null,
  base        text not null,
  base_lon    double precision not null,
  base_lat    double precision not null,
  certs       jsonb not null default '[]',
  shift_start real not null default 7,
  shift_end   real not null default 15,
  days        jsonb not null default '[1,2,3,4,5]',
  status      text not null default 'available' check (status in ('available', 'en_route', 'on_site', 'off')),
  status_at   timestamptz not null default now()
);

-- boats, vehicles, kits and what runs out
create table if not exists resources (
  id          text primary key,
  kind        text not null check (kind in ('boat', 'vehicle', 'kit', 'consumable', 'safety')),
  name        text not null,
  unit        text not null default 'u',
  qty         real not null default 1,
  min_qty     real not null default 0,
  status      text not null default 'ok' check (status in ('ok', 'maintenance')),
  notes       text not null default '',
  specs       jsonb not null default '{}'
);

-- what residents send in
create table if not exists requests (
  id          text primary key,
  user_id     text references users(id) on delete set null,
  kind        text not null,
  text        text not null default '',
  lon         double precision,
  lat         double precision,
  place       text not null default '',
  photo_id    text,
  transcript  text,
  summary     jsonb,
  status      text not null default 'new' check (status in ('new', 'job', 'closed', 'declined')),
  answer      text not null default '',
  job_id      text,
  created_at  timestamptz not null default now()
);

create table if not exists jobs (
  id           text primary key,
  code         text not null unique,
  type         text not null,
  status       text not null default 'draft' check (status in ('draft', 'open', 'offered', 'scheduled', 'in_progress', 'done', 'verified', 'cancelled')),
  priority     text not null default 'normal' check (priority in ('low', 'normal', 'high', 'urgent')),
  place        text not null,
  lon          double precision not null,
  lat          double precision not null,
  access       text not null check (access in ('boat', 'road', 'foot')),
  summary      text not null default '',
  scope_extra  jsonb not null default '[]',
  source       text not null default 'manual',
  source_ref   text,
  request_id   text references requests(id) on delete set null,
  crew_id      text references users(id) on delete set null,
  helper_id    text references users(id) on delete set null,
  boat_id      text references resources(id) on delete set null,
  date         text,
  start_hour   real,
  duration_h   real not null default 1,
  travel_km    real not null default 0,
  people       int not null default 1,
  materials    jsonb not null default '[]',
  estimate     jsonb,
  report       jsonb,
  auto         jsonb not null default '{}',
  created_by   text references users(id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists jobs_status on jobs (status);
create index if not exists jobs_crew on jobs (crew_id);

-- every change to a job, in order: the event log the board, the timeline and the record read
create table if not exists job_events (
  id          serial primary key,
  job_id      text not null references jobs(id) on delete cascade,
  at          timestamptz not null default now(),
  user_id     text references users(id) on delete set null,
  kind        text not null,
  note        text not null default '',
  data        jsonb not null default '{}'
);
create index if not exists job_events_job on job_events (job_id, at);

-- photos, scanned documents and voice notes (small, already shrunk in the browser)
create table if not exists attachments (
  id          text primary key,
  job_id      text references jobs(id) on delete cascade,
  request_id  text references requests(id) on delete cascade,
  kind        text not null check (kind in ('photo', 'document')),
  mime        text not null,
  data        text not null,
  created_by  text references users(id) on delete set null,
  created_at  timestamptz not null default now()
);

-- drinking-water lab results, typed in or read from a scanned sheet
create table if not exists water_tests (
  id          text primary key,
  place_id    text,
  place       text not null,
  lon         double precision,
  lat         double precision,
  sampled_on  text not null,
  lab         text not null default '',
  params      jsonb not null default '[]',
  verdict     text not null check (verdict in ('meets', 'fails', 'incomplete')),
  source      text not null default 'manual' check (source in ('manual', 'scan', 'field')),
  document_id text references attachments(id) on delete set null,
  job_id      text references jobs(id) on delete set null,
  created_by  text references users(id) on delete set null,
  created_at  timestamptz not null default now()
);

create table if not exists settings (
  key         text primary key,
  value       jsonb not null
);
`;
