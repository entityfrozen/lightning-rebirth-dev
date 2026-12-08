import test from 'node:test';
import assert from 'node:assert/strict';
import {mineLevels,mineNeighbors,seedMines} from '../public/arcade-v2.js';
test('all mine levels leave the first cell and its neighbors safe',()=>{
 for(const {rows,cols,mines:count} of Object.values(mineLevels)){
  for(const first of [0,Math.floor(rows*cols/2),rows*cols-1]){
   const mines=seedMines(first,rows,cols,count,()=>0.5);
   assert.equal(mines.size,count);
   assert.ok(!mines.has(first));
   assert.ok(mineNeighbors(first,rows,cols).every(i=>!mines.has(i)));
  }
 }
});
test('mine neighbors do not wrap across edges',()=>assert.deepEqual(mineNeighbors(0,9,9),[1,9,10]));
