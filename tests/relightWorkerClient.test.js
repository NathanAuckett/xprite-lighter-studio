import assert from "node:assert/strict";
import test from "node:test";
import { createRelightWorkerClient } from "../src/services/relightWorkerClient.js";

test("relight worker coalesces requests and reuses the active region cache", () => {
  const previousWorker = globalThis.Worker;

  class MockWorker {
    static instance;

    constructor() {
      this.listeners = {};
      this.messages = [];
      MockWorker.instance = this;
    }

    addEventListener(type, listener) {
      this.listeners[type] = listener;
    }

    postMessage(message, transfer) {
      this.messages.push({ message, transfer });
    }

    terminate() {}

    complete(messageIndex) {
      const { message } = this.messages[messageIndex];
      this.listeners.message({
        data: {
          type: "result",
          requestId: message.requestId,
          key: message.key,
          width: 1,
          height: 1,
          data: new ArrayBuffer(4),
        },
      });
    }
  }

  globalThis.Worker = MockWorker;
  try {
    const client = createRelightWorkerClient();
    const received = [];
    let inputCalls = 0;
    const getInput = () => {
      inputCalls++;
      return {
        sprite: { width: 1, height: 1, data: new Uint8ClampedArray(4) },
        normal: { width: 1, height: 1, data: new Uint8ClampedArray(4) },
      };
    };

    client.render({
      key: "frame:1:region",
      getInput,
      options: { position: { x: 1, y: 1 } },
      onResult: () => received.push("first"),
    });
    client.render({
      key: "frame:1:region",
      getInput,
      options: { position: { x: 2, y: 2 } },
      onResult: () => received.push("latest"),
    });

    const worker = MockWorker.instance;
    assert.equal(worker.messages.length, 1);
    worker.complete(0);

    assert.equal(worker.messages.length, 2);
    assert.equal(worker.messages[1].message.sprite, null);
    assert.equal(inputCalls, 1);
    assert.deepEqual(received, ["first"]);

    worker.complete(1);
    assert.deepEqual(received, ["first", "latest"]);
    client.terminate();
  } finally {
    if (previousWorker === undefined) {
      delete globalThis.Worker;
    } else {
      globalThis.Worker = previousWorker;
    }
  }
});
