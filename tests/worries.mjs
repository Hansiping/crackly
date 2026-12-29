// Run with Node 22.18+ or 24: node --test tests/worries.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import {matchWorry} from '../src/objects/match.ts'
import {limit} from '../src/objects/limit.ts'
import {heart} from '../src/objects/heart.ts'

test('selects worry toys without reviving retired designs',()=>{
  for(const [input,want] of [
    ['额度用完','limit'],['Codex','limit'],['out of tokens','limit'],
    ['明天又是周一','alarm'],['wake up','alarm'],['失恋','heart'],
    ['他不回我','heart'],['left on read','heart'],['抢票',undefined],['Esc',undefined],
  ]) assert.equal(matchWorry(input),want,input)
})

test('only the four lines of the supplied usage message are printed',()=>{
  const lines=[]
  limit.draw({fillText:s=>lines.push(s),measureText:s=>({width:s.length}),fillRect(){}})
  assert.equal(lines.length,4)
  assert.equal(lines.join(' ').replace('https:// chatgpt','https://chatgpt'),
    'You’ve hit your usage limit. Upgrade to Pro (https://chatgpt.com/explore/pro), visit https://chatgpt.com/settings/usage to purchase more credits or try again at 1:33 PM.')
})

test('heart outline is symmetric and tips stay above floor',()=>{
  for(let i=0;i<=360;i++){
    const a=i*Math.PI/180
    const p={x:Math.sin(a),y:Math.cos(a)*.87,z:0},q={...p,x:-p.x}
    heart.shape(p);heart.shape(q)
    assert.equal(p.x,-q.x);assert.equal(p.y,q.y);assert.ok(p.y>=-1.18)
  }
})
