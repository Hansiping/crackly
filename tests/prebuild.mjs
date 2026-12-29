import assert from 'node:assert/strict'
import {test} from 'node:test'
import {build} from 'esbuild'
const {outputFiles}=await build({stdin:{resolveDir:process.cwd(),contents:`
export {buildBody} from './src/toy/build'
export {recipes} from './src/toy/shapes'
export {objectRecipe} from './src/objects/models'
export {pack,unpack} from './src/toy/transfer'
`},bundle:true,write:false,platform:'node',format:'cjs'})
const api={exports:{}}
new Function('module','exports',outputFiles[0].text)(api,api.exports)
const {buildBody,recipes,objectRecipe,pack,unpack}=api.exports
for(const key of ['limit','heart','alarm','strawberry','chocolate','ice']){
  test('worker geometry matches direct build: '+key,()=>{
    const recipe=recipes[key]?.()??objectRecipe(key)
    const reference=buildBody(recipe,25,54)
    const {data,buffers}=pack(buildBody(recipe,25,54))
    const result=unpack(structuredClone(data,{transfer:buffers}))
    assert.ok(buffers.every(b=>b.byteLength===0))
    for(const k of ['shell','core','pick','crown']){
      const a=reference[k],b=result[k]
      if(!a){assert.equal(b,null);continue}
      assert.deepEqual(b.index.array,a.index.array)
      for(const [name,attr] of Object.entries(a.attributes)){
        assert.equal(b.attributes[name].itemSize,attr.itemSize)
        assert.deepEqual(b.attributes[name].array,attr.array)
      }
    }
    assert.deepEqual(result.shards,reference.shards)
    reference.dispose()
    result.dispose()
  })
}
