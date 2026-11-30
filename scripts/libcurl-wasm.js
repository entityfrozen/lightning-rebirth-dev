// libcurl-transport 1.5.2 starts its embedded WASM asynchronously, but
// constructs HTTPSession before waiting for it. The session constructor
// requires the native runtime to be ready. Wait in the SharedWorker itself.
export function awaitLibcurlWasm(source){
 const needle='    libcurl.set_websocket(this.wisp);\n    this.session = new libcurl.HTTPSession({';
 const replacement='    await libcurl.load_wasm();\n    libcurl.set_websocket(this.wisp);\n    this.session = new libcurl.HTTPSession({';
 if(source.split(needle).length!==2)throw Error('Libcurl transport init changed upstream; review WASM readiness patch.');
 return source.replace(needle,replacement);
}
