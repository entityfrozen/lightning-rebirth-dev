/* Adapted from UseInterstellar/Interstellar, commit 825340d18fe83adf898092feae3aa9183ef9e940. See third-party/interstellar/LICENSE. */
// Wisp over Cloudflare Workers sockets, used by src/server.js when it runs as a Worker.
// Runs directly in the Worker's fetch handler: each WebSocket gets its own session
// (its own stream map), so no Durable Object is needed.

const WISP_BUFFER_SIZE = 128;

const WISP_PACKET_CONNECT = 0x01;
const WISP_PACKET_DATA = 0x02;
const WISP_PACKET_CONTINUE = 0x03;
const WISP_PACKET_CLOSE = 0x04;

const WISP_CLOSE_UNKNOWN = 0x01;
const WISP_CLOSE_VOLUNTARY = 0x02;
const WISP_CLOSE_NETWORK = 0x03;
const WISP_CLOSE_INVALID = 0x41;
const WISP_CLOSE_UNREACHABLE = 0x42;

function wispPacket(type, streamId, payload = new Uint8Array()) {
  const out = new Uint8Array(5 + payload.length);
  const view = new DataView(out.buffer);
  out[0] = type;
  view.setUint32(1, streamId, true);
  out.set(payload, 5);
  return out;
}

function wispContinue(streamId, amount) {
  const payload = new Uint8Array(4);
  new DataView(payload.buffer).setUint32(0, amount, true);
  return wispPacket(WISP_PACKET_CONTINUE, streamId, payload);
}

function wispClose(streamId, reason) {
  return wispPacket(WISP_PACKET_CLOSE, streamId, new Uint8Array([reason]));
}

function wispParse(data) {
  const bytes = new Uint8Array(data);
  if (bytes.length < 5) throw new Error("Wisp packet too short");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return { type: bytes[0], streamId: view.getUint32(1, true), payload: bytes.slice(5) };
}

export function createWispSession(server, { connect, isBlockedHost }) {
  const streams = new Map();
  let connections = 0, bytes = 0, ended = false;
  function end(code, reason) {
    if (ended) return;
    console.info('Wisp session ending', { code, reason, connections, bytes });
    closeAllStreams();
    try { server.close(code, reason); } catch {}
  }
  const expiry = setTimeout(() => end(1000, 'Browser session expired'), 10 * 60 * 1000);
  function budget(size) { bytes += size; if (bytes > 32 * 1024 * 1024) { end(1008, 'Session bandwidth limit'); return false; } return true; }

  async function handleMessage(ws, data) {
    if (ended || typeof data === "string") return;
    const packetData = data instanceof ArrayBuffer ? data : ArrayBuffer.isView(data) ? data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) : await data.arrayBuffer();
    if (packetData.byteLength > 1024 * 1024) { end(1009, 'Packet too large'); return; }
    if (!budget(packetData.byteLength)) return;
    const p = wispParse(packetData);

    switch (p.type) {
      case WISP_PACKET_CONNECT:
        await handleConnect(ws, p);
        break;
      case WISP_PACKET_DATA:
        await handleData(ws, p);
        break;
      case WISP_PACKET_CLOSE:
        destroyStream(null, p.streamId, WISP_CLOSE_VOLUNTARY);
        break;
      default:
        break;
    }
  }

  async function handleConnect(ws, p) {
    if (p.streamId === 0 || streams.has(p.streamId) || p.payload.length < 3) {
      ws.send(wispClose(p.streamId, WISP_CLOSE_INVALID));
      return;
    }

    if (p.payload[0] !== 0x01) {
      ws.send(wispClose(p.streamId, WISP_CLOSE_INVALID));
      return;
    }

    const view = new DataView(p.payload.buffer, p.payload.byteOffset, p.payload.byteLength);
    const port = view.getUint16(1, true);
    const hostname = new TextDecoder().decode(p.payload.slice(3));

    if (++connections > 128 || streams.size >= 6 || ![80, 443].includes(port) || !hostname || hostname.length > 253 || isBlockedHost(hostname.toLowerCase())) {
      ws.send(wispClose(p.streamId, WISP_CLOSE_INVALID));
      return;
    }

    let socket;
    try {
      socket = connect({ hostname, port });
    } catch (error) {
      console.error(`Wisp connect failed: ${hostname}:${port}`, error);
      ws.send(wispClose(p.streamId, WISP_CLOSE_UNREACHABLE));
      return;
    }

    const stream = { socket, writer: socket.writable.getWriter(), closed: false, pending: 0, writeChain: Promise.resolve() };
    streams.set(p.streamId, stream);
    socket.closed?.catch(() => {});

    // Wait for Cloudflare's socket connection to succeed before announcing
    // the stream. Otherwise failed upstream connections appear as TLS EOFs.
    try {
      await socket.opened;
    } catch (error) {
      console.error("Wisp upstream TCP connection failed:", error?.message || String(error));
      destroyStream(ws, p.streamId, WISP_CLOSE_UNREACHABLE);
      return;
    }
    if (stream.closed || streams.get(p.streamId) !== stream) return;
    if (ws.readyState === WebSocket.OPEN) ws.send(wispContinue(p.streamId, WISP_BUFFER_SIZE - stream.pending));

    readFromSocket(ws, p.streamId, stream).catch(error => {
      console.error(`Wisp read failed for ${hostname}:${port}:`, error);
      destroyStream(ws, p.streamId, WISP_CLOSE_NETWORK);
    });
  }

  async function handleData(ws, p) {
    const stream = streams.get(p.streamId);
    if (!stream || stream.closed) {
      ws.send(wispClose(p.streamId, WISP_CLOSE_UNKNOWN));
      return;
    }

    // CONTINUE advertises available buffer slots, not an incremental credit.
    if (stream.pending >= WISP_BUFFER_SIZE) {
      destroyStream(ws, p.streamId, WISP_CLOSE_INVALID);
      return;
    }
    stream.pending++;
    stream.writeChain = stream.writeChain
      .then(() => stream.closed ? undefined : stream.writer.write(p.payload))
      .then(() => {
        stream.pending--;
        if (!stream.closed && ws.readyState === WebSocket.OPEN) ws.send(wispContinue(p.streamId, WISP_BUFFER_SIZE - stream.pending));
      })
      .catch(error => {
        console.error("Wisp TCP write failed:", error);
        destroyStream(ws, p.streamId, WISP_CLOSE_NETWORK);
      });

    await stream.writeChain;
  }

  async function readFromSocket(ws, streamId, stream) {
    const reader = stream.socket.readable.getReader();
    try {
      while (!stream.closed) {
        const { value, done } = await reader.read();
        if (done) {
          destroyStream(ws, streamId, WISP_CLOSE_NETWORK);
          break;
        }
        if (!value || value.byteLength === 0) continue;
        if (ws.readyState !== WebSocket.OPEN) break;
        if (!budget(value.byteLength)) break;
        ws.send(wispPacket(WISP_PACKET_DATA, streamId, value));
      }
    } finally {
      reader.releaseLock();
    }
  }

  function destroyStream(ws, streamId, reason) {
    const stream = streams.get(streamId);
    if (!stream) return;

    stream.closed = true;
    streams.delete(streamId);
    try {
      Promise.resolve(stream.writer.close()).catch(() => {});
    } catch {}
    try {
      Promise.resolve(stream.socket.close()).catch(() => {});
    } catch {}
    if (ws && ws.readyState === WebSocket.OPEN) {
      try {
        ws.send(wispClose(streamId, reason));
      } catch {}
    }
  }

  function closeAllStreams() {
    if (ended) return;
    ended = true;
    clearTimeout(expiry);
    for (const [streamId, stream] of streams) {
      stream.closed = true;
      try {
        Promise.resolve(stream.writer.close()).catch(() => {});
      } catch {}
      try {
        Promise.resolve(stream.socket.close()).catch(() => {});
      } catch {}
      streams.delete(streamId);
    }
  }

  server.addEventListener("message", event => {
    handleMessage(server, event.data).catch(error => {
      console.error("Wisp message error:", error);
      end(1011, 'Wisp server error');
    });
  });
  server.addEventListener('close', event => {
    if (!ended) console.info('Wisp peer closed', { code: Number(event?.code || 0), clean: Boolean(event?.wasClean), connections, bytes });
    closeAllStreams();
  });
  server.addEventListener('error', () => end(1011, 'Wisp websocket error'));

  server.send(wispContinue(0, WISP_BUFFER_SIZE));
}

export function handleWispUpgrade(request, { connect, isBlockedHost }) {
  if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
    return new Response("Expected WebSocket", { status: 426, headers: { Upgrade: "websocket" } });
  }

  const [client, server] = Object.values(new WebSocketPair());
  server.accept();
  server.binaryType = "arraybuffer";
  createWispSession(server, { connect, isBlockedHost });

  return new Response(null, { status: 101, webSocket: client });
}
