import test from 'node:test';
import assert from 'node:assert/strict';
import {ROBLOX_RELEASE,formatCountdown} from '../public/countdown.js';
test('Roblox countdown uses Wednesday midnight ET and total hours',()=>{
 assert.equal(new Date(ROBLOX_RELEASE).toISOString(),'2026-12-02T05:00:00.000Z');
 assert.equal(formatCountdown(49*3600000+62000),'49:01:02');
 assert.equal(formatCountdown(1),'00:00:01');assert.equal(formatCountdown(-1),'00:00:00');
});
