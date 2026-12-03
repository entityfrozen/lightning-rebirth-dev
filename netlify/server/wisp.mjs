import {server as wisp, logging} from '@mercuryworkshop/wisp-js/server';
import {resolvePublic} from './public-socket.mjs';

// Use MercuryWorkshop's Wisp protocol and TCP implementation. DNS stays
// inside Chroma's public-address policy, and the resolved IP is used directly.
Object.assign(wisp.options, {
  allow_direct_ip: false,
  allow_private_ips: false,
  allow_loopback_ips: false,
  allow_udp_streams: false,
  allow_tcp_streams: true,
  port_whitelist: [80, 443],
  stream_limit_total: 7,
  stream_limit_per_host: 7,
  dns_method: resolvePublic,
  dns_ttl: 0,
  parse_real_ip: false,
  send_buffer_size: 128,
  wisp_version: 2
});

// Upstream's HTTP router logs the request path, which contains a session
// ticket. Attach its connection object directly and never log that path.
logging.set_level(logging.NONE);

const SESSION_LIMIT = 32 * 1024 * 1024;
const MAX_STREAMS = 6;
const MAX_ATTEMPTS = 128;

class LimitedConnection extends wisp.ServerConnection {
  attempts = 0;

  create_stream(id, type, hostname, port) {
    // The library inserts the pending stream before checking its own limits.
    // Enforce the actual cap here as well, including streams resolving DNS.
    if (++this.attempts > MAX_ATTEMPTS) {
      this.ws.close(1008, 'Browser connection limit');
      return;
    }
    if (Object.keys(this.streams).length >= MAX_STREAMS) {
      this.send_close_packet(id, 0x42).catch(() => this.ws.close(1011));
      return;
    }
    super.create_stream(id, type, hostname, port);
  }
}

export function attachWisp(ws) {
  let bytes = 0;
  const count = data => {
    bytes += typeof data === 'string' ? Buffer.byteLength(data) : data.byteLength;
    if (bytes <= SESSION_LIMIT) return true;
    ws.close(1008, 'Browser bandwidth limit');
    return false;
  };
  const send = ws.send.bind(ws);
  ws.send = (data, ...args) => {
    if (count(data) && ws.readyState === ws.OPEN) return send(data, ...args);
  };
  ws.on('message', count);
  const expiry = setTimeout(() => ws.close(1000, 'Browser session expired'), 10 * 60 * 1000);
  ws.once('close', () => clearTimeout(expiry));

  // Existing clients that omit the Wisp subprotocol use v1, just as in
  // upstream routeRequest. Clients that negotiate it can use v2.
  const session = new LimitedConnection(ws, '/wisp/', {
    wisp_version: ws.protocol ? 2 : 1
  });
  return session.setup().then(() => session.run()).catch(async () => {
    console.warn('Wisp session ended unexpectedly');
    try { await session.cleanup(); } catch { ws.close(1011); }
  });
}
