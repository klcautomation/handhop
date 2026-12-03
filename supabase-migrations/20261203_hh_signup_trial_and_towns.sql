-- HandHop: grant a 90-day free trial on contractor self-serve registration, expand
-- the allowed towns list, and map zips for the new towns. No row updates:
-- existing workspaces (including G's Home Service) are left untouched.

create or replace function public.hh_allowed_towns()
returns text[]
language sql
immutable
as $$
  select array[
    'Charlestown',
    'Sellersburg',
    'Jeffersonville',
    'Clarksville',
    'New Albany',
    'Louisville',
    'Georgetown (47122)',
    'Floyds Knobs',
    'Other Kentuckiana'
  ]::text[]
$$;

create or replace function public.hh_town_zips(p_town text)
returns text[]
language sql
immutable
as $$
  select case public.hh_norm_text(p_town)
    when 'jeffersonville' then array['47130','47131']
    when 'clarksville' then array['47129']
    when 'sellersburg' then array['47172']
    when 'newalbany' then array['47150','47151']
    when 'charlestown' then array['47111']
    when 'louisville' then array['40202','40203','40204','40205','40206','40207','40208','40209','40210','40211','40212','40213','40214','40215','40216','40217','40218','40219','40220','40222','40223','40229','40241','40242','40243','40245','40258','40272','40291','40299']
    when 'georgetown47122' then array['47122']
    when 'georgetown' then array['47122']
    when 'floydsknobs' then array['47119']
    else '{}'::text[]
  end
$$;

create or replace function public.hh_access_allowed(ws uuid)
returns boolean
language plpgsql
stable
security definer
set search_path to 'public', 'pg_temp'
as $$
declare w public.workspaces;
begin
  select * into w from public.workspaces where id = ws;
  if not found then return false; end if;
  -- G's (paid Angi leads) and KLC internal / founder-flagged workspaces stay open.
  if w.id = public.hh_gs_workspace() then return true; end if;
  if w.plan = 'internal' then return true; end if;
  if w.founder then return true; end if;
  if coalesce(w.subscription_status, '') = 'trialing' then
    return (w.trial_ends_at is null or w.trial_ends_at > now());
  end if;
  return coalesce(w.subscription_status, '') = 'active';
end
$$;

create or replace function public.hh_register_contractor(p_name text, p_services text[], p_towns text[], p_terms_accepted boolean, p_terms_version text default null)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  uid uuid := auth.uid();
  nm text; ws uuid; svc text; twn text; mk text; zip text;
  svcs text[] := '{}'; twns text[] := '{}';
  allowed_s text[] := public.hh_allowed_services();
  allowed_t text[] := public.hh_allowed_towns();
  trial_end timestamptz := now() + interval '90 days';
begin
  if uid is null then perform public.hh_fail('unauthenticated', 'Sign in first'); end if;
  if p_terms_accepted is not true or p_terms_version is distinct from public.hh_current_terms_version() then
    perform public.hh_fail('invalid', 'Please agree to the Terms of Service and Privacy Policy. If this keeps happening, refresh the page.');
  end if;
  nm := public.hh_clean(p_name, 80);
  if nm = '' then perform public.hh_fail('invalid', 'Enter a crew or business name'); end if;
  if exists (select 1 from public.memberships m where m.user_id = uid)
     or exists (select 1 from public.workspaces w where w.owner_id = uid) then
    perform public.hh_fail('exists', 'You already have a workspace');
  end if;

  if p_services is not null then
    foreach svc in array p_services loop
      svc := public.hh_clean(svc, 60);
      if svc <> '' and svc = any(allowed_s) and not (svc = any(svcs)) then svcs := array_append(svcs, svc); end if;
    end loop;
  end if;
  if p_towns is not null then
    foreach twn in array p_towns loop
      twn := public.hh_clean(twn, 40);
      if twn <> '' and twn = any(allowed_t) and not (twn = any(twns)) then twns := array_append(twns, twn); end if;
    end loop;
  end if;
  if cardinality(svcs) < 1 then perform public.hh_fail('invalid', 'Pick at least one service'); end if;
  if cardinality(twns) < 1 then perform public.hh_fail('invalid', 'Pick at least one town'); end if;

  insert into public.workspaces (name, owner_id, founder, plan, admins_see_team_money, subscription_status, trial_ends_at, services, towns, terms_accepted_at, terms_version)
    values (nm, uid, false, 'pending', false, 'trialing', trial_end, svcs, twns, now(), public.hh_current_terms_version())
    returning id into ws;
  insert into public.memberships (workspace_id, user_id, role) values (ws, uid, 'owner');
  insert into public.profiles (id, display_name) values (uid, nm)
    on conflict (id) do update set display_name = excluded.display_name;

  foreach twn in array twns loop
    mk := public.hh_norm_text(twn);
    foreach svc in array svcs loop
      insert into public.lead_routes (workspace_id, match_key, service_key)
        values (ws, mk, public.hh_norm_text(svc))
        on conflict (workspace_id, match_key, service_key) do nothing;
      foreach zip in array public.hh_town_zips(twn) loop
        insert into public.lead_routes (workspace_id, match_key, service_key)
          values (ws, zip, public.hh_norm_text(svc))
          on conflict (workspace_id, match_key, service_key) do nothing;
      end loop;
    end loop;
  end loop;

  return jsonb_build_object('ok', true, 'workspaceId', ws, 'status', 'trialing', 'accessAllowed', true, 'trialEndsAt', trial_end);
end
$$;
