/**
 * In-process load test: fires concurrent requests at the real app and reports per-endpoint
 * latency plus event-loop delay. Usage: npx tsx scripts/bench.ts [concurrency] [requests]
 */
import "reflect-metadata";
import type { AddressInfo } from "node:net";
import { monitorEventLoopDelay } from "node:perf_hooks";
import { loadConfig } from "../src/config/index.js";
import { createContainer } from "../src/container.js";

const concurrency = Number(process.argv[2] ?? 20);
const total = Number(process.argv[3] ?? 400);
const urls = [
  "/health",
  "/movies?page=500",
  "/movies/680",
  "/movies/year/1995?page=3",
  "/movies/year/2010?order=desc",
  "/movies/genre/comedy?page=40",
  "/movies/genre/Science%20Fiction",
];

const t0 = performance.now();
const container = await createContainer(loadConfig({ ...process.env, LOG_LEVEL: "silent" }));
const startupMs = performance.now() - t0;
const server = container.app.listen(0);
await new Promise((r) => server.once("listening", r));
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

for (const u of urls) await fetch(base + u).then((r) => r.arrayBuffer()); // warm-up

const latencies = new Map<string, number[]>(urls.map((u) => [u, []]));
const loop = monitorEventLoopDelay({ resolution: 1 });
loop.enable();
let next = 0;
const wall = performance.now();
await Promise.all(
  Array.from({ length: concurrency }, async () => {
    while (next < total) {
      const url = urls[next++ % urls.length]!;
      const s = performance.now();
      const res = await fetch(base + url);
      await res.arrayBuffer();
      if (!res.ok) throw new Error(`${url} -> ${res.status}`);
      latencies.get(url)!.push(performance.now() - s);
    }
  }),
);
const wallMs = performance.now() - wall;
loop.disable();

const pct = (xs: number[], p: number) => [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(xs.length * p))]!;
console.log(`startup ${startupMs.toFixed(0)}ms | ${total} requests, concurrency ${concurrency}, ${(total / (wallMs / 1000)).toFixed(0)} req/s`);
for (const [u, xs] of latencies) console.log(`${u.padEnd(34)} p50 ${pct(xs, 0.5).toFixed(1).padStart(7)}ms  p99 ${pct(xs, 0.99).toFixed(1).padStart(7)}ms`);
console.log(`event-loop delay  p50 ${(loop.percentile(50) / 1e6).toFixed(1)}ms  p99 ${(loop.percentile(99) / 1e6).toFixed(1)}ms  max ${(loop.max / 1e6).toFixed(1)}ms`);

server.close();
await container.close();
