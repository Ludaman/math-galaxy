const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const ROOT_DIR = path.resolve(__dirname, "..", "..");

function makeStubEl(id = "") {
  const classes = new Set();
  return {
    id,
    classList: {
      add(...cls) { cls.forEach((c) => classes.add(c)); },
      remove(...cls) { cls.forEach((c) => classes.delete(c)); },
      toggle(cls, force) {
        if (force === true) { classes.add(cls); return true; }
        if (force === false) { classes.delete(cls); return false; }
        if (classes.has(cls)) { classes.delete(cls); return false; }
        classes.add(cls);
        return true;
      },
      contains(cls) { return classes.has(cls); }
    },
    style: {},
    dataset: {},
    options: [{ textContent: "" }, { textContent: "" }],
    addEventListener() {},
    querySelectorAll() { return []; },
    querySelector() { return null; },
    appendChild(child) {
      this.children.push(child);
      return child;
    },
    children: [],
    innerHTML: "",
    textContent: "",
    value: ""
  };
}

function makeMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k)
  };
}

function createAppSandbox() {
  const localStorage = makeMemoryStorage();
  const elementsById = new Map();
  const getById = (id) => {
    if (!elementsById.has(id)) elementsById.set(id, makeStubEl(id));
    return elementsById.get(id);
  };

  const sandbox = {
    console,
    Math,
    Date,
    Array,
    Object,
    String,
    Number,
    Boolean,
    Set,
    Map,
    RegExp,
    JSON,
    TextEncoder,
    TextDecoder,
    Uint8Array,
    btoa: (str) => Buffer.from(str, "binary").toString("base64"),
    atob: (b64) => Buffer.from(b64, "base64").toString("binary"),
    parseInt,
    parseFloat,
    isNaN,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    localStorage,
    document: {
      getElementById: getById,
      querySelectorAll: () => [],
      querySelector: () => null,
      createElement: () => makeStubEl(),
      addEventListener() {},
      documentElement: makeStubEl("html"),
      body: makeStubEl("body")
    },
    history: { state: null, pushState() {}, replaceState() {} },
    window: {
      MATH_LESSONS: {},
      SoundFX: { setMuted() {}, click() {}, correct() {}, wrong() {}, unlock() {}, missionComplete() {} },
      addEventListener() {},
      scrollTo() {},
      localStorage
    }
  };
  sandbox.window.window = sandbox.window;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  return { sandbox, makeMemoryStorage, elementsById };
}

function runRepoScript(sandbox, relPath) {
  const absPath = path.join(ROOT_DIR, relPath);
  const code = fs.readFileSync(absPath, "utf8");
  vm.runInContext(code, sandbox, { filename: relPath });
}

module.exports = {
  ROOT_DIR,
  createAppSandbox,
  makeMemoryStorage,
  runRepoScript
};
