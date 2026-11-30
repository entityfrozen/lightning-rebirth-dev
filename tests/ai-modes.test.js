import test from 'node:test';
import assert from 'node:assert/strict';
import {AI_MODEL,AI_MODES,aiOptions,resolveMode} from '../public/ai-modes.js';
test('three AI modes use genuine NVIDIA reasoning settings and bounded budgets',()=>{
 const instant=aiOptions('instant'),smart=aiOptions('smart'),ultra=aiOptions('ultra');
 assert.equal(instant.body.model,AI_MODEL);
 assert.deepEqual([instant.body.reasoning_effort,smart.body.reasoning_effort,ultra.body.reasoning_effort],['none','low','high']);
 assert.ok(instant.body.max_tokens<smart.body.max_tokens&&smart.body.max_tokens<ultra.body.max_tokens);
 assert.ok(instant.timeout<smart.timeout&&smart.timeout<ultra.timeout);
 assert.equal(resolveMode('__proto__'),'instant');
 assert.equal(Object.keys(AI_MODES).length,3);
 assert.deepEqual(aiOptions('invalid'),instant);
});
