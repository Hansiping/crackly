import type { Flavor, Worry } from './contract'
export type Model = Flavor | Worry
export type Cycle = {
  model: Model
  chosen: boolean
  ink: string
  broken: boolean
  released: boolean
}
export const initial:Cycle={model:'alarm',chosen:false,ink:'',broken:false,released:false}

export function destination(state:Cycle, match?:Worry):Model {
  if(match)return match
  return state.chosen && state.model!=='limit' ? state.model : 'strawberry'
}

type Action =
  | {type:'select', model:Model}
  | {type:'submit', model:Model, text:string}
  | {type:'clear'|'reset'|'break'}

export function change(state:Cycle,action:Action):Cycle{
  switch(action.type){
    case 'select':
      if(state.ink && action.model==='limit')return state
      return {...initial,chosen:true,model:action.model,ink:state.ink}
    case 'submit':
      return {...initial,chosen:true,model:action.model,ink:action.model==='limit'?'':action.text.trim()}
    case 'reset':
      return {...state,broken:false,released:false}
    case 'clear':
      return {...state,ink:'',released:false}
    case 'break':
      return state.broken?state:{...state,broken:true,released:!!state.ink,ink:''}
  }
}
