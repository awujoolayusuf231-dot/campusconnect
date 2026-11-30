begin;

do $preflight$
begin
  if to_regclass('public.profiles') is null
     or to_regclass('public.follows') is null
     or to_regclass('public.opportunities') is null
     or to_regclass('public.study_notes') is null
     or to_regclass('public.learning_quizzes') is null
     or to_regclass('public.competitions') is null
     or to_regclass('public.competition_submissions') is null
     or to_regclass('public.competition_registrations') is null
     or to_regprocedure('public.get_public_share_preview(text,text)') is null
     or to_regprocedure('public.internal_profile_visible(uuid,uuid)') is null
     or to_regprocedure('public.internal_blocked_either(uuid,uuid)') is null
     or to_regprocedure('public.effective_status_internal(uuid)') is null
     or to_regprocedure('public.account_is_listed(uuid)') is null
     or to_regprocedure('public.feature_enabled(text)') is null
     or to_regprocedure('public.has_permission(text)') is null
     or to_regprocedure('public.log_admin_action(uuid,text,text,text,text,jsonb)') is null
     or to_regclass('public.permissions') is null
     or to_regclass('public.role_permissions') is null then
    raise exception 'Public previews, badge controls, and competition standings require the existing content and account-security foundations';
  end if;
  if to_regclass('public.profile_trust_badges') is not null
     or to_regprocedure('public.get_public_share_directory(text,integer,integer)') is not null
     or to_regprocedure('public.get_public_competition_leaderboard(uuid)') is not null
     or to_regprocedure('public.get_profile_follower_counts(uuid[])') is not null then
    raise exception 'One or more public preview or trust badge objects already exist; inspect schema drift before applying this migration';
  end if;
end
$preflight$;

create function public.get_public_share_directory(
  p_type text,
  p_limit integer default 30,
  p_offset integer default 0
) returns table(identifier text, preview jsonb)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_type text := lower(btrim(coalesce(p_type, '')));
  v_limit integer := least(greatest(coalesce(p_limit, 30), 1), 50);
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
begin
  if v_type = 'opportunity' then
    return query
      select o.id::text, public.get_public_share_preview(v_type, o.id::text)
      from public.opportunities o
      where o.status = 'published'
        and (o.deadline is null or o.deadline >= current_date)
        and public.feature_enabled('opportunities')
      order by o.featured desc, coalesce(o.deadline, date '9999-12-31'), o.created_at desc
      limit v_limit offset v_offset;
  elsif v_type = 'study-note' then
    return query
      select n.id::text, public.get_public_share_preview(v_type, n.id::text)
      from public.study_notes n
      where n.status = 'approved'
      order by n.created_at desc, n.id
      limit v_limit offset v_offset;
  elsif v_type = 'quiz' then
    return query
      select q.id::text, public.get_public_share_preview(v_type, q.id::text)
      from public.learning_quizzes q
      where q.status = 'published'
        and public.effective_status_internal(q.owner_id) = 'active'
      order by q.updated_at desc, q.id
      limit v_limit offset v_offset;
  elsif v_type = 'competition' then
    return query
      select c.id::text, public.get_public_share_preview(v_type, c.id::text)
      from public.competitions c
      where c.verification_status = 'approved'
        and c.status <> 'cancelled'
        and public.feature_enabled('interuniversity_competitions')
      order by c.starts_at desc, c.id
      limit v_limit offset v_offset;
  else
    raise exception 'invalid_public_directory' using errcode = '22023';
  end if;
end
$$;

create function public.get_public_competition_leaderboard(p_competition_id uuid default null)
returns table(
  competition_id uuid,
  competition_name text,
  scope text,
  institution_name text,
  department text,
  entry_count bigint,
  best_score numeric,
  average_score numeric,
  rank bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  with eligible as (
    select c.id as competition_id,
      c.name as competition_name,
      i.name as institution_name,
      nullif(btrim(p.department), '') as department,
      s.score
    from public.competitions c
    join public.competition_submissions s on s.competition_id = c.id and s.score is not null
    join public.competition_registrations r on r.id = s.registration_id and r.status = 'registered'
    join public.profiles p on p.id = r.user_id
    join public.institutions i on i.id = p.institution_id and i.is_active
    where c.verification_status = 'approved'
      and c.status in ('live', 'completed')
      and (p_competition_id is null or c.id = p_competition_id)
      and public.feature_enabled('interuniversity_competitions')
  ),
  grouped as (
    select e.competition_id, e.competition_name, 'institution'::text as scope,
      e.institution_name, null::text as department,
      count(*)::bigint as entry_count, max(e.score)::numeric as best_score,
      round(avg(e.score), 2)::numeric as average_score
    from eligible e
    group by e.competition_id, e.competition_name, e.institution_name
    having count(*) >= 3
    union all
    select e.competition_id, e.competition_name, 'department'::text as scope,
      e.institution_name, e.department,
      count(*)::bigint as entry_count, max(e.score)::numeric as best_score,
      round(avg(e.score), 2)::numeric as average_score
    from eligible e
    where e.department is not null
    group by e.competition_id, e.competition_name, e.institution_name, e.department
    having count(*) >= 3
  ),
  ranked as (
    select g.*,
      rank() over (partition by g.competition_id, g.scope order by g.average_score desc, g.best_score desc) as rank
    from grouped g
  )
  select r.competition_id, r.competition_name, r.scope, r.institution_name, r.department,
    r.entry_count, r.best_score, r.average_score, r.rank
  from ranked r
  order by r.competition_id, r.scope, r.rank, r.institution_name, r.department
  limit 200
$$;

create function public.get_profile_follower_counts(p_profile_ids uuid[])
returns table(profile_id uuid, follower_count bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null or not public.account_is_listed(v_uid) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if coalesce(cardinality(p_profile_ids), 0) > 50 then
    raise exception 'too_many_profiles' using errcode = '22023';
  end if;

  return query
    select p.id, count(f.follower_id)::bigint
    from (select distinct requested.id from unnest(coalesce(p_profile_ids, '{}'::uuid[])) as requested(id) where requested.id is not null) ids
    join public.profiles p on p.id = ids.id
    left join public.follows f on f.followee_id = p.id
    where public.internal_profile_visible(p.id, v_uid)
      and not public.internal_blocked_either(v_uid, p.id)
    group by p.id;
end
$$;

create table public.profile_trust_badges (
  user_id uuid not null references public.profiles(id) on delete cascade,
  badge_type text not null check (badge_type in ('course_rep', 'contributor')),
  granted_by uuid not null references auth.users(id) on delete restrict,
  granted_at timestamptz not null default now(),
  primary key (user_id, badge_type)
);
alter table public.profile_trust_badges enable row level security;
revoke all on table public.profile_trust_badges from public, anon, authenticated;

insert into public.permissions(key, description)
values ('profiles.manage_badges', 'Grant or revoke verified course representative and contributor badges')
on conflict (key) do update set description = excluded.description;
insert into public.role_permissions(role, permission)
values ('admin', 'profiles.manage_badges'), ('owner', 'profiles.manage_badges')
on conflict do nothing;

create function public.get_visible_profile_badges(p_username text)
returns table(badge_type text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_user_id uuid;
begin
  if char_length(btrim(coalesce(p_username, ''))) not between 3 and 30 then
    return;
  end if;
  select p.id into v_user_id
  from public.profiles p
  where lower(p.username) = lower(btrim(p_username))
    and public.effective_status_internal(p.id) in ('active', 'restricted')
    and (
      (v_uid is null and p.visibility = 'public')
      or (v_uid is not null and (public.internal_profile_visible(p.id, v_uid) or public.has_permission('users.view')))
    )
  limit 1;
  if v_user_id is null then
    return;
  end if;
  return query
    select b.badge_type
    from public.profile_trust_badges b
    where b.user_id = v_user_id
    order by b.badge_type;
end
$$;

create function public.admin_set_profile_trust_badge(
  p_user_id uuid,
  p_badge_type text,
  p_granted boolean
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
begin
  if v_actor is null or not public.has_permission('profiles.manage_badges') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_badge_type not in ('course_rep', 'contributor') or p_granted is null then
    raise exception 'invalid_badge' using errcode = '22023';
  end if;
  if not exists (
    select 1 from public.profiles p
    where p.id = p_user_id
      and public.effective_status_internal(p.id) in ('active', 'restricted')
  ) then
    raise exception 'profile_not_found' using errcode = '22023';
  end if;

  if p_granted then
    insert into public.profile_trust_badges(user_id, badge_type, granted_by)
    values (p_user_id, p_badge_type, v_actor)
    on conflict (user_id, badge_type) do update
      set granted_by = excluded.granted_by, granted_at = now();
  else
    delete from public.profile_trust_badges
    where user_id = p_user_id and badge_type = p_badge_type;
  end if;

  perform public.log_admin_action(
    v_actor,
    case when p_granted then 'profile.badge.grant' else 'profile.badge.revoke' end,
    'profile',
    p_user_id::text,
    null,
    jsonb_build_object('badge_type', p_badge_type)
  );
end
$$;

revoke all on function public.get_public_share_directory(text, integer, integer),
  public.get_public_competition_leaderboard(uuid),
  public.get_profile_follower_counts(uuid[]),
  public.get_visible_profile_badges(text),
  public.admin_set_profile_trust_badge(uuid, text, boolean)
  from public, anon, authenticated;
grant execute on function public.get_public_share_directory(text, integer, integer),
  public.get_public_competition_leaderboard(uuid),
  public.get_visible_profile_badges(text)
  to anon, authenticated;
grant execute on function public.get_profile_follower_counts(uuid[]) to authenticated;
grant execute on function public.admin_set_profile_trust_badge(uuid, text, boolean) to authenticated;

do $postflight$
begin
  if not (select relrowsecurity from pg_class where oid = 'public.profile_trust_badges'::regclass)
     or has_table_privilege('anon', 'public.profile_trust_badges', 'SELECT')
     or has_table_privilege('authenticated', 'public.profile_trust_badges', 'SELECT')
     or has_function_privilege('anon', 'public.get_profile_follower_counts(uuid[])', 'execute')
     or has_function_privilege('anon', 'public.admin_set_profile_trust_badge(uuid,text,boolean)', 'execute') then
    raise exception 'Public preview and trust badge security postflight failed';
  end if;
end
$postflight$;

commit;
