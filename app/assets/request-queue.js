'use strict';

// A result, timeout, or transport failure consumes the request exactly once.
function requestQueue(timeoutMs) {
  const pending = new Map();

  function take(id) {
    const entry = pending.get(id);
    if (!entry) return null;
    pending.delete(id);
    clearTimeout(entry.timer);
    return entry.callback;
  }

  function receive(id, value) {
    take(id)?.(value);
  }

  function send(id, callback, onTimeout, transport) {
    const timer = setTimeout(() => receive(id, onTimeout), timeoutMs);
    pending.set(id, {timer, callback});
    try {
      transport();
      return true;
    } catch {
      take(id);
      return false;
    }
  }

  return {send, receive};
}
