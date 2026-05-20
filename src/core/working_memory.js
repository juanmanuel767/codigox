const scratchpad = new Map();

export function setScratchpad(key, value) {
  scratchpad.set(key, value);
}

export function getScratchpad(key) {
  return scratchpad.get(key) || null;
}

export function getAllScratchpad() {
  const obj = {};
  for (const [k, v] of scratchpad.entries()) {
    obj[k] = v;
  }
  return obj;
}

export function clearScratchpad() {
  scratchpad.clear();
}
