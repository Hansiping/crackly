import {buildBody} from './build'
import {recipes} from './shapes'
import {objectRecipe} from '../objects/models'
import {pack,type Job} from './transfer'
self.onmessage=({data:{key,detail,cells}}:MessageEvent<Job>)=>{
  const recipe=key==='alarm'||key==='heart'||key==='limit'?objectRecipe(key):recipes[key]()
  const {data,buffers}=pack(buildBody(recipe,detail,cells))
  self.postMessage({key,data},{transfer:buffers})
}
