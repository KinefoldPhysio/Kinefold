-- Supabase owns auth.sessions. Never write to it or grant the API direct access.
set local search_path=pg_catalog,pm;
grant select(name) on pm.versions to pm_worker;

create function pm.session_active(candidate uuid) returns boolean
language plpgsql stable security definer set search_path='' as $$
begin
 if candidate is null or pm.actor() is null or to_regclass('auth.sessions') is null then return false; end if;
 return exists(select 1 from auth.sessions s where s.user_id=pm.actor() and s.id=candidate);
end $$;
revoke all on function pm.session_active(uuid) from public;
grant execute on function pm.session_active(uuid) to pm_worker;

-- Called as a startup check with no user context. An empty Auth table is valid.
create function pm.can_verify_sessions() returns boolean
language plpgsql stable security definer set search_path='' as $$
begin
 if to_regclass('auth.sessions') is null then return false; end if;
 perform s.id,s.user_id from auth.sessions s limit 0;
 return true;
exception when insufficient_privilege or undefined_column or undefined_table then return false;
end $$;
revoke all on function pm.can_verify_sessions() from public;
grant execute on function pm.can_verify_sessions() to pm_worker;
