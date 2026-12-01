create or replace function public.voice_end_room(p_room uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_status text;
begin
  select status into v_status
  from public.voice_rooms
  where id = p_room and host_id = (select auth.uid())
  for update;

  if not found then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  if v_status <> 'live' then
    raise exception 'room_not_live' using errcode = '22023';
  end if;

  update public.voice_rooms
  set status = 'ended', ended_at = now(), host_disconnected_at = null
  where id = p_room and status = 'live';

  update public.voice_room_members
  set left_at = coalesce(left_at, now())
  where room_id = p_room;
end
$function$;
