begin;

create function public.get_public_share_preview(p_type text, p_identifier text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_type text := lower(btrim(coalesce(p_type, '')));
  v_identifier text := btrim(coalesce(p_identifier, ''));
  v_preview jsonb;
begin
  if char_length(v_identifier) < 1 or char_length(v_identifier) > 150 then
    return null;
  end if;

  if v_type = 'profile' then
    select jsonb_strip_nulls(jsonb_build_object(
      'kind', 'profile',
      'title', p.display_name,
      'subtitle', '@' || p.username,
      'description', nullif(p.bio, ''),
      'details', jsonb_strip_nulls(jsonb_build_array(
        nullif(i.name, ''),
        nullif(p.department, ''),
        nullif(p.academic_level, '')
      ))
    ))
    into v_preview
    from public.profiles p
    left join public.institutions i on i.id = p.institution_id
    where lower(p.username) = lower(v_identifier)
      and p.visibility = 'public'
      and public.effective_status_internal(p.id) = 'active'
    limit 1;
  elsif v_type = 'opportunity' then
    if v_identifier !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      return null;
    end if;
    select jsonb_strip_nulls(jsonb_build_object(
      'kind', 'opportunity',
      'title', o.title,
      'subtitle', o.organization,
      'description', coalesce(nullif(o.description, ''), o.summary),
      'details', jsonb_strip_nulls(jsonb_build_array(
        initcap(o.category),
        case when o.deadline is not null then 'Deadline: ' || o.deadline::text end
      ))
    ))
    into v_preview
    from public.opportunities o
    where o.id = v_identifier::uuid
      and o.status = 'published'
      and (o.deadline is null or o.deadline >= current_date)
      and public.feature_enabled('opportunities')
    limit 1;
  elsif v_type = 'study-note' then
    if v_identifier !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      return null;
    end if;
    select jsonb_strip_nulls(jsonb_build_object(
      'kind', 'study-note',
      'title', n.title,
      'subtitle', c.code || ' · ' || c.title,
      'description', n.description,
      'details', jsonb_strip_nulls(jsonb_build_array(
        d.name,
        i.name,
        n.level || ' level',
        initcap(n.semester) || ' semester'
      ))
    ))
    into v_preview
    from public.study_notes n
    join public.academic_courses c on c.id = n.course_id and c.is_active
    join public.academic_departments d on d.id = c.department_id and d.is_active
    join public.institutions i on i.id = d.institution_id and i.is_active
    where n.id = v_identifier::uuid
      and n.status = 'approved'
    limit 1;
  elsif v_type = 'quiz' then
    if v_identifier !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      return null;
    end if;
    select jsonb_strip_nulls(jsonb_build_object(
      'kind', 'quiz',
      'title', q.title,
      'subtitle', coalesce(c.code || ' · ' || c.title, 'CampusConnect quiz'),
      'description', nullif(q.description, ''),
      'details', jsonb_build_array(
        (select count(*)::text || ' questions'
         from public.learning_quiz_questions question
         where question.quiz_id = q.id)
      ),
      'items', coalesce((
        select jsonb_agg(jsonb_build_object(
          'prompt', question.prompt,
          'options', coalesce((
            select jsonb_agg(option.option_text order by option.position)
            from public.learning_quiz_options option
            where option.question_id = question.id
          ), '[]'::jsonb)
        ) order by question.position)
        from public.learning_quiz_questions question
        where question.quiz_id = q.id
      ), '[]'::jsonb)
    ))
    into v_preview
    from public.learning_quizzes q
    left join public.academic_courses c on c.id = q.course_id
    where q.id = v_identifier::uuid
      and q.status = 'published'
      and public.effective_status_internal(q.owner_id) = 'active'
    limit 1;
  elsif v_type = 'competition' then
    if v_identifier !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      return null;
    end if;
    select jsonb_strip_nulls(jsonb_build_object(
      'kind', 'competition',
      'title', c.name,
      'subtitle', initcap(c.category),
      'description', c.description,
      'details', jsonb_strip_nulls(jsonb_build_array(
        'Registration closes: ' || c.registration_closes_at::date::text,
        'Starts: ' || c.starts_at::date::text,
        nullif(c.participation_type, ''),
        nullif(c.prizes, '')
      ))
    ))
    into v_preview
    from public.competitions c
    where c.id = v_identifier::uuid
      and c.verification_status = 'approved'
      and c.status <> 'cancelled'
      and public.feature_enabled('interuniversity_competitions')
    limit 1;
  else
    return null;
  end if;

  return v_preview;
end
$$;

revoke all on function public.get_public_share_preview(text, text) from public, anon, authenticated;
grant execute on function public.get_public_share_preview(text, text) to anon, authenticated;

commit;
