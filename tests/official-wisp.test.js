import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {server as wisp} from '@mercuryworkshop/wisp-js/server';
import {attachWisp} from '../netlify/server/wisp.mjs';

class MockSocket extends EventEmitter {
  OPEN = 1;
  readyState = 1;
  protocol = '';
  bufferedAmount = 0;
  sent = [];
  send(data) { this.sent.push(new Uint8Array(data)); }
  close() {
    if (this.readyState !== this.OPEN) return;
    this.readyState = 3;
    this.onclose?.();
    this.emit('close');
  }
}

test('official Wisp transport retains destination restrictions', async () => {
  assert.equal(wisp.options.allow_private_ips, false);
  assert.equal(wisp.options.allow_loopback_ips, false);
  assert.equal(wisp.options.allow_direct_ip, false);
  assert.equal(wisp.options.allow_udp_streams, false);
  assert.deepEqual(wisp.options.port_whitelist, [80,443]);
  await assert.rejects(wisp.options.dns_method('localhost'), /not allowed/);
  await assert.rejects(wisp.options.dns_method('chroma-browser-staging.netlify.app'), /not allowed/);
});

test('official Wisp starts with the v1 CONTINUE packet', async () => {
  const socket = new MockSocket();
  const run = attachWisp(socket);
  try {
    await new Promise(resolve => setImmediate(resolve));
    const initial = socket.sent[0];
    assert.ok(initial);
    assert.equal(initial[0],3);
    assert.equal(new DataView(initial.buffer,initial.byteOffset,initial.byteLength).getUint32(1,true),0);
    assert.equal(new DataView(initial.buffer,initial.byteOffset,initial.byteLength).getUint32(5,true),128);
  } finally {
    socket.close();
    await run;
  }
});
