import {readdir,readFile,mkdir,writeFile} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
export const migrations = await Promise.all((await readdir(new URL('../database/',import.meta.url)))
  .filter(f=>/^\d+_[a-z_]+\.sql$/.test(f)).sort().map(async name=>({
    name,sql:await readFile(new URL('../database/'+name,import.meta.url),'utf8')
  })))
export function migrationText({name,sql}) {
  return '-- '+name+'\n'+sql+"\ninsert into pm.versions(name) values('"+name+"');\n"
}
export const setupSql='-- Physio Manager Clinic. Empty database only.\nbegin;\n'+migrations.map(migrationText).join('\n')+'commit;\n'
if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
 await mkdir('artifacts',{recursive:true})
 await writeFile('artifacts/clinic-setup.sql',setupSql)
 console.log('Created artifacts/clinic-setup.sql locally. No database was contacted.')
}
