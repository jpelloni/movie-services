import { type ChildProcess, spawn } from "node:child_process";
import net from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { childProcessEnv } from "../helpers/testConfig.js";

// Exercises the real entrypoint as a child process.
const children: ChildProcess[] = [];
afterEach(() => children.splice(0).forEach((c) => c.kill("SIGKILL")));

function startServer(port: number) {
  const child = spawn(process.execPath, ["--import", "tsx", "src/server.ts"], {
    env: childProcessEnv({ PORT: String(port), LOG_LEVEL: "info" }),
  });
  children.push(child);
  let output = "";
  child.stdout?.on("data", (d) => (output += d));
  child.stderr?.on("data", (d) => (output += d));
  const exited = new Promise<number | string | null>((resolve) => child.on("exit", (code, signal) => resolve(code ?? signal)));
  const waitFor = async (text: string) => {
    while (!output.includes(text)) {
      // A child killed by a signal has exitCode null and signalCode set; fail fast either way.
      if (child.exitCode !== null || child.signalCode !== null) {
        throw new Error(`server exited early (code ${child.exitCode}, signal ${child.signalCode}):\n${output}`);
      }
      await new Promise((r) => setTimeout(r, 100));
    }
  };
  return { child, exited, waitFor, output: () => output };
}

async function freePort(): Promise<number> {
  const srv = net.createServer().listen(0);
  await new Promise((r) => srv.once("listening", r));
  const { port } = srv.address() as net.AddressInfo;
  await new Promise((r) => srv.close(r));
  return port;
}

describe("server entrypoint", () => {
  it("exits non-zero and does not claim to be listening when the port is taken", async () => {
    const blocker = net.createServer().listen(0);
    await new Promise((r) => blocker.once("listening", r));
    const { port } = blocker.address() as net.AddressInfo;
    try {
      const server = startServer(port);
      expect(await server.exited).toBe(1);
      expect(server.output()).toContain("Failed to start HTTP server");
      expect(server.output()).not.toContain("Movie API listening");
    } finally {
      blocker.close();
    }
  }, 60_000);

  // POSIX signal semantics: on Windows, kill() terminates the child instead of delivering SIGTERM.
  it.skipIf(process.platform === "win32")("ignores a second signal while draining in-flight requests, then exits cleanly", async () => {
    const port = await freePort();
    const server = startServer(port);
    await server.waitFor("Movie API listening");

    // A half-sent request keeps the HTTP server draining after the first signal.
    const socket = net.connect(port);
    await new Promise((r) => socket.once("connect", r));
    socket.write("GET /health HTTP/1.1\r\nHost: localhost\r\n");

    server.child.kill("SIGTERM");
    await server.waitFor("Shutting down");
    server.child.kill("SIGINT");
    await server.waitFor("Shutdown already in progress");
    expect(server.child.exitCode).toBeNull(); // still draining, DBs not closed early

    socket.destroy();
    expect(await server.exited).toBe(0);
    expect(server.output()).not.toMatch(/CannotExecuteNotConnected|Error closing/);
  }, 60_000);
});
