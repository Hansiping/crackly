// Build an explicit asset list. No photos, user text or authentication responses.
import {readFileSync,writeFileSync,readdirSync} from 'node:fs'
import {createHash} from 'node:crypto'
const assets=readdirSync('dist',{recursive:true,withFileTypes:true})
  .filter(f=>f.isFile()&&f.name!=='sw.js')
  .map(f=>f.parentPath.slice(4)+'/'+f.name).sort()
const hash=createHash('sha256')
for(const path of assets)hash.update(path).update(readFileSync('dist'+path))
const source=readFileSync('scripts/sw.js','utf8')
const version=hash.update(source).digest('hex').slice(0,16)
writeFileSync('dist/sw.js', 'const cacheName="crackly-'+version+'",assets='+JSON.stringify(assets)+';\n'+source)
