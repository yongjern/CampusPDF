import { test } from 'node:test';
import assert from 'node:assert/strict';
import { viewport, guard, change, arrange, range, drag, select, type Page, type History } from './engine.ts';
const page: Page = {id:'a',base:null,media:[-10,-20,200,300],crop:[-15,5,90,205],userUnit:2,rotation:0,layers:[{id:'a',kind:'image',asset:'img',x:10,y:20,width:20,height:20,visible:true,locked:false}]};
test('crop intersection, user unit, clockwise rotation, inverse and pan',()=>{
  const expected = {0:[10,380],90:[20,10],180:[190,20],270:[380,190]};
  for(const rotation of [0,90,180,270] as const){
    const v = viewport({...page,rotation},.75,{x:-5,y:13});
    const q = v.pt({x:-5,y:15});
    const [x,y] = expected[rotation];
    assert.deepEqual(v.screen(q),{x:x-5,y:y+13});
    assert.deepEqual(v.raw(v.inverse(v.screen(q))),{x:-5,y:15});
  }
});
test('strict size and page ranges',()=>{
  guard(9999999); assert.throws(()=>guard(10000000));
  const pages=[page,{...page,id:'b'}];
  assert.deepEqual(range(pages,'2,1-2'),[pages[1],page]);
  for(const s of ['0','1-3','2-1','1,']) assert.throws(()=>range(pages,s));
});
test('one rotated drag snaps, undoes, redoes and respects lock',()=>{
  const h:History={past:[],future:[],now:{id:'p',version:1,fonts:[],pages:[{...page,rotation:90}]}};
  const move=(p:Page)=>drag(p,'a',{x:0,y:0},{x:10,y:8},.75,{x:[20],y:[]});
  const next=change(h,d=>move(d.pages[0]));
  const p=next.now.pages[0];
  assert.equal(p.layers[0].x,20); assert.equal(p.layers[0].y,30);
  assert.equal(select(p,{x:21,y:31}),'a');
  assert.equal(change(next,'undo').now.pages[0].layers[0].x,10);
  assert.deepEqual(change(change(next,'undo'),'redo').now,next.now);
  const locked=structuredClone(p); locked.layers[0].locked=true; move(locked);
  assert.equal(locked.layers[0].x,20);
  const order=[1,2,3]; arrange(order,0,2); assert.deepEqual(order,[2,3,1]);
});
