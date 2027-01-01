-- One row per account plus one shared counter. No messages or profile data.
create schema if not exists fitpulse_private;
revoke all on schema fitpulse_private from public, anon, authenticated;
create table fitpulse_private.ai_usage (
  bucket text primary key,
  day_utc date not null,
  daily integer not null,
  minute_utc timestamp not null,
  burst integer not null
);
alter table fitpulse_private.ai_usage enable row level security;
revoke all on fitpulse_private.ai_usage from public, anon, authenticated;

-- Acquire the shared lock first so concurrent serverless invocations cannot overspend.
create function fitpulse_private.reserve_ai() returns text
language plpgsql security definer set search_path = '' as $$
declare
  who text := auth.uid()::text;
  moment timestamp := statement_timestamp() at time zone 'UTC';
  today date := moment::date;
  slot timestamp := date_trunc('minute', moment);
  usage_row fitpulse_private.ai_usage%rowtype;
begin
  if who is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then
    return 'signin';
  end if;
  insert into fitpulse_private.ai_usage values ('total',today,0,slot,0)
    on conflict do nothing;
  select * into usage_row from fitpulse_private.ai_usage where bucket='total' for update;
  if usage_row.day_utc=today and usage_row.daily>=200 then return 'shared'; end if;

  insert into fitpulse_private.ai_usage values (who,today,0,slot,0)
    on conflict do nothing;
  select * into usage_row from fitpulse_private.ai_usage where bucket=who for update;
  if usage_row.day_utc=today and usage_row.daily>=20 then return 'daily'; end if;
  if usage_row.minute_utc=slot and usage_row.burst>=5 then return 'minute'; end if;

  update fitpulse_private.ai_usage set
    daily=case when day_utc=today then daily+1 else 1 end, day_utc=today,
    burst=case when minute_utc=slot then burst+1 else 1 end, minute_utc=slot
    where bucket in ('total',who);
  return 'ok';
end;
$$;
revoke all on function fitpulse_private.reserve_ai() from public, anon, authenticated;
grant usage on schema fitpulse_private to authenticated;
grant execute on function fitpulse_private.reserve_ai() to authenticated;
create function public.fitpulse_reserve_ai() returns text
language sql security invoker set search_path = '' as $$
  select fitpulse_private.reserve_ai();
$$;
revoke all on function public.fitpulse_reserve_ai() from public, anon, authenticated;
grant execute on function public.fitpulse_reserve_ai() to authenticated;
