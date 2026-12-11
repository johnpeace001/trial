-- EVORA — daily life fields on the journal.
--
-- Every column is nullable or defaulted, so existing rows stay valid and the
-- check-in remains answerable in twenty seconds. Weight is intentionally kept
-- out of any view or aggregate that could be exposed to a shared reader.

alter table public.daily_logs
  add column if not exists water_glasses     smallint,
  add column if not exists sleep_hours       numeric(3,1),
  add column if not exists sleep_quality     text,
  add column if not exists stress            smallint,
  add column if not exists movement_minutes  smallint,
  add column if not exists supplements       text[] not null default '{}',
  add column if not exists digestion         text,
  add column if not exists libido            text,
  add column if not exists weight_kg         numeric(5,1);

-- Bounded ranges: bad data is easier to prevent than to clean up later.
alter table public.daily_logs
  drop constraint if exists daily_logs_water_range,
  drop constraint if exists daily_logs_sleep_range,
  drop constraint if exists daily_logs_stress_range,
  drop constraint if exists daily_logs_movement_range,
  drop constraint if exists daily_logs_weight_range;

alter table public.daily_logs
  add constraint daily_logs_water_range    check (water_glasses is null or water_glasses between 0 and 16),
  add constraint daily_logs_sleep_range    check (sleep_hours is null or sleep_hours between 0 and 14),
  add constraint daily_logs_stress_range   check (stress is null or stress between 1 and 5),
  add constraint daily_logs_movement_range check (movement_minutes is null or movement_minutes between 0 and 300),
  add constraint daily_logs_weight_range   check (weight_kg is null or weight_kg between 30 and 250);

-- Constrain the enumerations without needing custom types.
alter table public.daily_logs
  drop constraint if exists daily_logs_sleep_quality_check,
  drop constraint if exists daily_logs_digestion_check,
  drop constraint if exists daily_logs_libido_check;

alter table public.daily_logs
  add constraint daily_logs_sleep_quality_check
    check (sleep_quality is null or sleep_quality in ('restless','broken','fair','good','deep')),
  add constraint daily_logs_digestion_check
    check (digestion is null or digestion in ('normal','sluggish','bloated','loose','nauseous')),
  add constraint daily_logs_libido_check
    check (libido is null or libido in ('low','steady','high'));

comment on column public.daily_logs.water_glasses is 'Glasses of water, 0–16. Optional.';
comment on column public.daily_logs.weight_kg is 'Private weight log. Never included in shared views.';
