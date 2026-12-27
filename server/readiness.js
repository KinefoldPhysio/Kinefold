import {migrations} from '../scripts/schema.js'

// Run under the same role switching and connection pool as a normal request.
// Never return details of the database, configured provider or identities in HTTP.
export async function verifyDatabase(database){
 if(!database)throw Error('Missing database connection.')
 await database.worker(async db=>{
  const {restricted,private_schema,row_protected,unpublished,session_access}=await db.need(`
    select
      (select not (rolsuper or rolbypassrls or rolinherit or rolcreaterole or rolcreatedb or rolreplication)
        from pg_roles where rolname=session_user)
        and not has_schema_privilege(session_user,'pm','usage')
        and not exists(select from pg_roles where rolname in ('pm_worker','pm_runtime')
          and (rolsuper or rolbypassrls or rolcanlogin or rolcreaterole or rolcreatedb or rolreplication))
        and not exists(select from pg_auth_members m
          join pg_roles grantee on m.member=grantee.oid join pg_roles granted on m.roleid=granted.oid
          where grantee.rolname in ('pm_worker','pm_runtime') or
           (grantee.rolname=session_user and (m.admin_option or granted.rolname not in ('pm_worker','pm_runtime')))) as restricted,
      not exists(select from pg_roles where rolname in ('anon','authenticated','authenticator','service_role')
        and (has_schema_privilege(oid,'pm','usage')
          or pg_has_role(oid,'pm_runtime','member') or pg_has_role(oid,'pm_worker','member'))) as private_schema,
      not exists(select from pg_class where relnamespace='pm'::regnamespace
        and relkind in ('r','p') and relname<>'versions' and not relrowsecurity) as row_protected,
      not exists(select from pg_publication_tables where schemaname='pm') as unpublished,
      pm.can_verify_sessions() as session_access`)
  if(!restricted)throw Error('Database login must be a dedicated restricted NOINHERIT login.')
  if(!private_schema||!unpublished||!row_protected)throw Error('Check private schema grants, publications and RLS.')
  if(!session_access)throw Error('Auth session verification is unavailable.')
  const rows=await db.rows('select name from pm.versions order by name')
  if(migrations.length!==rows.length||rows.some((r,i)=>r.name!==migrations[i].name))throw Error('The clinic database version does not match this release.')
 })
 await database.as(null,async db=>{
  const {closed}=await db.need('select pm.actor() is null and pm.org() is null and not exists(select from patients) as closed')
  if(!closed)throw Error('Runtime must deny access without a verified user.')
 })
}

export const sessionActive=(database,user,session)=>database.worker(async db=>
 (await db.need('select pm.session_active($1) as active',[session])).active,user)
