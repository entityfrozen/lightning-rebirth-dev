import test from 'node:test';
import assert from 'node:assert/strict';
import {stackOverlap} from '../public/arcade-extra.js';

test('Stack cuts away the portion of a block outside the tower',()=>{
 const top={x:100,w:80};
 assert.deepEqual(stackOverlap(top,120),{x:120,w:60});
 assert.deepEqual(stackOverlap(top,70),{x:100,w:50});
 assert.deepEqual(stackOverlap(top,100),top);
 assert.equal(stackOverlap(top,180),null);
 assert.equal(stackOverlap(top,20),null);
});
