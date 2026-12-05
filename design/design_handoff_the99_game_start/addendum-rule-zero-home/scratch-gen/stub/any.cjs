const h = { get: (t, k) => (k === "__esModule" ? true : k === "then" ? undefined : k === Symbol.toPrimitive ? () => "" : P), apply: () => P, construct: () => P };
const P = new Proxy(function () {}, h);
module.exports = P;
