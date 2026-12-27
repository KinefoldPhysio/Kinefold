import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {hostedSetupSql,migrations,upgradeSql} from '../../scripts/schema.js'

test('the shipped Supabase installer is generated, private and password-free',async()=>{
 const release=await readFile(new URL('../../setup/clinic-setup.sql',import.meta.url),'utf8')
 assert.equal(release.replace(/\r\n/g,'\n'),hostedSetupSql,'Regenerate the installer with npm run db:setup.')
 assert.match(release,/create role clinic_api login noinherit nosuperuser/i)
 assert.doesNotMatch(release,/(password\s+['"]|postgres(?:ql)?:\/\/|sb_secret_|sb_publishable_)/i)
 assert.equal((release.match(/insert into pm.versions\(name\)/g)||[]).length,migrations.length)
})
test('upgrade starts with exactly a known version prefix',()=>{
 const names=migrations.map(m=>m.name)
 assert.equal(upgradeSql(names),'')
 const sql=upgradeSql(names.slice(0,-1),{hosted:true})
 assert.match(sql,/lock table pm.versions/)
 assert.ok(sql.includes(migrations.at(-1).sql))
 assert.doesNotMatch(sql,/create role|drop table/i)
 for(const invalid of [[],names.slice(1),names.toReversed(),[...names,'999_unreleased.sql'],[names[0],names[0]]]){
  assert.throws(()=>upgradeSql(invalid),/known clinic release/)
 }
})
