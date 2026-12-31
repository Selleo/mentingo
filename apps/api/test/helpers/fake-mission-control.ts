import { createServer } from "node:http";

import type { IncomingHttpHeaders } from "node:http";
import type { AddressInfo } from "node:net";

export type MissionControlRequest = {
  method: string;
  path: string;
  headers: IncomingHttpHeaders;
  body: string;
};

export type FakeMissionControl = {
  origin: string;
  received: MissionControlRequest[];
  /** What it answers from now on. */
  answer: { status: number; body: unknown };
  close: () => Promise<unknown>;
};

/** A local server in place of Mission Control, so requests are really signed and sent. */
export async function startFakeMissionControl(): Promise<FakeMissionControl> {
  const server = createServer((incoming, response) => {
    const chunks: Buffer[] = [];

    incoming.on("data", (chunk: Buffer) => chunks.push(chunk));
    incoming.on("end", () => {
      const { status, body } = missionControl.answer;

      missionControl.received.push({
        method: incoming.method ?? "",
        path: incoming.url ?? "",
        headers: incoming.headers,
        body: Buffer.concat(chunks).toString(),
      });
      response.writeHead(status, {
        "Content-Type": "application/json",
        ...(status === 302 && { Location: "/elsewhere" }),
      });
      response.end(JSON.stringify(body));
    });
  });

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));

  const missionControl: FakeMissionControl = {
    origin: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    received: [],
    answer: { status: 200, body: null },
    close: () => new Promise((resolve) => server.close(resolve)),
  };

  return missionControl;
}
