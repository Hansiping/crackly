import {test} from 'node:test'
import assert from 'node:assert/strict'
import {initial,change,destination} from '../src/print-cycle.ts'
import {matchWorry} from '../src/objects/match.ts'
const select=(state,model)=>change(state,{type:'select',model})
const submit=(state,text)=>change(state,{type:'submit',text,model:destination(state,matchWorry(text))})
const reset=s=>change(s,{type:'reset'})
const crush=s=>change(s,{type:'break'})
test('default clock recommends strawberry for free text, selection overrides the default',()=>{
 assert.equal(initial.model,'alarm')
 assert.equal(submit(initial,'加班好烦').model,'strawberry')
 for(const toy of ['chocolate','alarm','heart','strawberry','ice'])assert.equal(submit(select(initial,toy),'加班好烦').model,toy)
})
test('automatic matches and fixed notice',()=>{
 assert.equal(submit(initial,'明天不想早起').model,'alarm')
 assert.equal(submit(initial,'breakup').model,'heart')
 assert.equal(submit(initial,'额度用完了').ink,'')
 assert.equal(submit(select(initial,'limit'),'加班好烦').model,'strawberry')
})
test('transfer and reset before break, no return after break',()=>{
 let s=submit(initial,'加班好烦')
 for(const toy of ['heart','alarm','ice','chocolate','strawberry']){
   s=reset(select(s,toy))
   assert.equal(s.ink,'加班好烦')
   assert.equal(select(s,'limit'),s)
 }
 const broken=crush(s)
 assert.equal(broken.released,true)
 assert.equal(broken.ink,'')
 assert.equal(crush(broken),broken)
 assert.equal(reset(broken).ink,'')
 assert.equal(select(broken,'alarm').ink,'')
 assert.equal(reset(broken).released,false)
})
test('clear without breaking and new worry after release',()=>{
 const s=submit(initial,'今天好烦')
 assert.equal(change(s,{type:'clear'}).ink,'')
 assert.equal(submit(crush(s),'新烦恼').ink,'新烦恼')
 assert.equal(initial.ink,'')
})
