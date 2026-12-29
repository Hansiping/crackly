import {BufferGeometry,BufferAttribute,Vector3,type TypedArray} from 'three'
import type {Body} from './build'
import type {Flavor,Worry} from '../contract'

export type Job={key:Flavor|Worry,detail:number,cells:number}
type MeshData={attrs:[string,TypedArray,number][],index:TypedArray}
export function pack(body:Body){
  const buffers:ArrayBuffer[]=[]
  function mesh(g:BufferGeometry):MeshData {
    const index=g.index!.array
    buffers.push(index.buffer as ArrayBuffer)
    const attrs:MeshData['attrs']=Object.entries(g.attributes).map(([name,a])=>{
      buffers.push(a.array.buffer as ArrayBuffer)
      return [name,a.array,a.itemSize]
    })
    return {index,attrs}
  }
  const {shell,core,pick,crown,shards}=body
  const data={shell:mesh(shell),core:mesh(core),pick:mesh(pick),crown:crown&&mesh(crown),
    shards:shards.map(s=>({center:s.center.toArray(),normal:s.normal.toArray(),radius:s.radius}))}
  return {data,buffers}
}
export type Result={key:Job['key'],data:ReturnType<typeof pack>['data']}
export function unpack(data:Result['data']):Body{
  function mesh({attrs,index}:MeshData){
    const g=new BufferGeometry()
    for(const [name,array,size] of attrs)g.setAttribute(name,new BufferAttribute(array,size))
    g.setIndex(new BufferAttribute(index,1))
    return g
  }
  const shell=mesh(data.shell),core=mesh(data.core),pick=mesh(data.pick),crown=data.crown&&mesh(data.crown)
  const shards=data.shards.map(s=>({center:new Vector3().fromArray(s.center),normal:new Vector3().fromArray(s.normal),radius:s.radius}))
  return {shell,core,pick,crown,shards,dispose(){shell.dispose();core.dispose();pick.dispose();crown?.dispose()}}
}
