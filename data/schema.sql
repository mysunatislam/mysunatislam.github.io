-- FirstPass: production design for Postgres. The demo does not run this; it keeps state in the browser.
create table clinics (id uuid primary key, name text not null, state char(2) not null, tz text not null, region text not null);
create table users (id uuid primary key, clinic_id uuid not null references clinics, role text not null check (role in ('coordinator','doctor','patient','steward','admin')));
create table plans (id text primary key, name text not null, type text not null, state char(2));
create table policies (id text primary key, plan_id text not null references plans, code text not null, version text not null, source text not null);
create table criteria (id text, policy_id text references policies, kind text not null, threshold int, waiver text, medicare_source text, primary key (policy_id, id));
create table rules (id text, plan_type text not null, item text not null, urgency text not null, value int not null, unit text not null, from_date date not null, to_date date, status text not null check (status in ('in_force','proposed')), source_url text not null, primary key (id, plan_type, item, urgency, from_date));
create table patients (id uuid primary key, clinic_id uuid not null references clinics, alias text not null, lang text not null default 'en');
create table cases (id uuid primary key, clinic_id uuid not null references clinics, patient_id uuid not null references patients, policy_id text references policies, urgency text not null default 'standard', status text not null, received_at timestamptz, due_at timestamptz, rule_id text);
create table chart_lines (id uuid primary key, case_id uuid not null references cases, line_no int not null, text text not null, label text, polarity text check (polarity in ('present','absent','possible','past')), confidence real, part2 boolean not null default false, unique (case_id, line_no));
create table findings (id uuid primary key, case_id uuid not null references cases, criterion text not null, result text not null check (result in ('met','not_met','not_found')), line_no int, amount int, needed int, confirmed_by uuid references users,
  check (result <> 'met' or line_no is not null), -- no "met" without a chart line
  foreign key (case_id, line_no) references chart_lines (case_id, line_no)); -- and the line must be in the same case
create table letters (id uuid primary key, case_id uuid not null references cases, body jsonb not null, approved_by uuid references users, created_at timestamptz not null default now());
create table decisions (id uuid primary key, case_id uuid not null references cases, outcome text not null, reason text, notice_date date not null);
create table appeals (id uuid primary key, case_id uuid not null references cases, decision_id uuid not null references decisions, appeal_by date, body jsonb not null, signed_by uuid references users);
create table attestations (id uuid primary key, case_id uuid not null references cases, doctor_id uuid not null references users, statement text not null, at timestamptz not null default now());
create table audit_log (id uuid not null unique, seq bigint, clinic_id uuid not null references clinics, case_id uuid references cases, at timestamptz not null, actor text not null, action text not null, before text, after text, prev_hash char(64) not null, hash char(64) not null, primary key (clinic_id, seq));

-- Row-level security: each clinic sees only its own rows. The app sets app.clinic_id, app.user_id and app.role per request.
alter table users enable row level security;
alter table patients enable row level security;
alter table cases enable row level security;
alter table chart_lines enable row level security;
alter table findings enable row level security;
alter table letters enable row level security;
alter table decisions enable row level security;
alter table appeals enable row level security;
alter table attestations enable row level security;
alter table audit_log enable row level security;
create policy own_clinic on users using (clinic_id = current_setting('app.clinic_id')::uuid);
create policy own_clinic on patients using (clinic_id = current_setting('app.clinic_id')::uuid);
create policy own_clinic on cases using (clinic_id = current_setting('app.clinic_id')::uuid);
create policy via_case on chart_lines using (exists (select 1 from cases c where c.id = case_id));
create policy via_case on findings using (exists (select 1 from cases c where c.id = case_id));
create policy via_case on letters using (exists (select 1 from cases c where c.id = case_id));
create policy via_case on decisions using (exists (select 1 from cases c where c.id = case_id));
create policy via_case on appeals using (exists (select 1 from cases c where c.id = case_id));
create policy doctor_attests on attestations for insert with check (current_setting('app.role') = 'doctor' and doctor_id = current_setting('app.user_id')::uuid);
create policy read_attest on attestations for select using (exists (select 1 from cases c where c.id = case_id));
create policy read_audit on audit_log for select using (clinic_id = current_setting('app.clinic_id')::uuid and current_setting('app.role') in ('steward','admin'));
create policy add_audit on audit_log for insert with check (clinic_id = current_setting('app.clinic_id')::uuid);
-- No update or delete policy on audit_log, so rows can only be added.
