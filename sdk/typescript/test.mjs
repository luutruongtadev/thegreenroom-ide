import { strict as assert } from "node:assert";
import { connect } from "./index.ts";
let receive;
const sent = [];
const channel = connect(
  (value) => {
    if (typeof value !== "string") throw new TypeError();
    return value;
  },
  {
    onMessage: (fn) => {
      receive = fn;
    },
    postMessage: (s) => sent.push(s),
  },
);
channel.send({ op: "refresh" });
assert.deepEqual(sent, ['{"op":"refresh"}']);
const events = [];
const off = channel.subscribe((s) => events.push(s));
receive("invalid");
receive("42");
receive('"ok"');
off();
receive('"ignored"');
assert.deepEqual(events, ["ok"]);
