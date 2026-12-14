const f = new Proxy(function () {}, { get: (_t, k) => (k === "then" ? undefined : k === "__esModule" ? true : f), apply: () => undefined, construct: () => f });
module.exports = f;
