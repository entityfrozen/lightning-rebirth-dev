self.onmessage = event => { if (event.data === 21) self.postMessage(42); };
