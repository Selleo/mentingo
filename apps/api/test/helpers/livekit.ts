import { createHash, randomUUID } from "node:crypto";

import { Type, type Static } from "@sinclair/typebox";
import { Value } from "@sinclair/typebox/value";
import {
  AccessToken,
  Room,
  RoomServiceClient,
  TokenVerifier,
  TwirpError,
} from "livekit-server-sdk";

import type { createSecretFactory } from "../factory/secret.factory";

export const FAKE_LIVEKIT_CONFIG = {
  url: "wss://livekit.example.test",
  apiKey: "fake-livekit-api-key",
  apiSecret: "fake-livekit-api-secret-with-32-plus-chars",
} as const;

export type LiveKitTestConfig = { url: string; apiKey: string; apiSecret: string };

export const UNCONFIGURED_LIVEKIT: LiveKitTestConfig = { url: "", apiKey: "", apiSecret: "" };

/**
 * Replaces the LiveKit room service with in-memory rooms. The SDK's room client cannot run in the
 * e2e runner, which cannot load its ESM-only dependency without `--experimental-vm-modules`, so
 * only its room calls are stubbed; access tokens and webhook signatures stay real.
 */
export function createFakeLiveKitRoomService() {
  const rooms = new Map<string, Room>();
  const createRoom = jest.spyOn(RoomServiceClient.prototype, "createRoom");
  const listRooms = jest.spyOn(RoomServiceClient.prototype, "listRooms");
  const deleteRoom = jest.spyOn(RoomServiceClient.prototype, "deleteRoom");

  const reset = () => {
    rooms.clear();
    createRoom.mockReset();
    listRooms.mockReset();
    deleteRoom.mockReset();

    createRoom.mockImplementation(async (options) => {
      const room = new Room({
        sid: `RM_${randomUUID()}`,
        name: options.name,
        maxParticipants: options.maxParticipants,
        metadata: options.metadata,
        numParticipants: 0,
      });
      rooms.set(room.name, room);

      return room;
    });
    listRooms.mockImplementation(async (names) =>
      [...rooms.values()].filter((room) => !names?.length || names.includes(room.name)),
    );
    deleteRoom.mockImplementation(async (roomName) => {
      if (!rooms.delete(roomName)) {
        throw new TwirpError("Not Found", "requested room does not exist", 404, "not_found");
      }
    });
  };

  return {
    rooms,
    createRoom,
    deleteRoom,
    reset,
    setParticipantCount: (roomName: string, participantCount: number) => {
      const room = rooms.get(roomName);
      if (room) room.numParticipants = participantCount;
    },
    closeRoomOnProvider: (roomName: string) => rooms.delete(roomName),
    restore: () => {
      createRoom.mockRestore();
      listRooms.mockRestore();
      deleteRoom.mockRestore();
    },
  };
}

export type FakeLiveKitRoomService = ReturnType<typeof createFakeLiveKitRoomService>;

/** Stores the tenant's LiveKit connection; call inside a tenant context. */
export const storeLiveKitSettings = (
  secretFactory: ReturnType<typeof createSecretFactory>,
  config: LiveKitTestConfig = FAKE_LIVEKIT_CONFIG,
) =>
  Promise.all([
    secretFactory.create({ name: "LIVEKIT_URL", value: config.url }),
    secretFactory.create({ name: "LIVEKIT_API_KEY", value: config.apiKey }),
    secretFactory.create({ name: "LIVEKIT_API_SECRET", value: config.apiSecret }),
  ]);

/** Signs a webhook body the way LiveKit does: a JWT from the API key carrying the body's SHA-256. */
export async function signLiveKitWebhook(
  rawBody: string,
  { apiKey, apiSecret }: Pick<LiveKitTestConfig, "apiKey" | "apiSecret"> = FAKE_LIVEKIT_CONFIG,
) {
  const token = new AccessToken(apiKey, apiSecret);
  token.sha256 = createHash("sha256").update(rawBody).digest("base64");

  return token.toJwt();
}

export const buildLiveKitIdentity = (sessionId: string, userId: string) =>
  `lt:${sessionId}:${userId}`;

export type LiveKitWebhookEventInput = {
  event: string;
  roomName: string;
  identity?: string;
  participantMetadata?: string;
  occurredAt?: Date;
};

export const buildLiveKitWebhookBody = ({
  event,
  roomName,
  identity,
  participantMetadata,
  occurredAt = new Date(),
}: LiveKitWebhookEventInput) =>
  JSON.stringify({
    id: `EV_${randomUUID()}`,
    event,
    createdAt: Math.floor(occurredAt.getTime() / 1000),
    room: { name: roomName },
    ...(identity && {
      participant: { sid: `PA_${randomUUID()}`, identity, metadata: participantMetadata ?? "" },
    }),
  });

const participantTokenClaimsSchema = Type.Object({
  sub: Type.String(),
  video: Type.Object({
    room: Type.String(),
    roomJoin: Type.Boolean(),
    canPublishSources: Type.Array(Type.String()),
  }),
});

export type ParticipantTokenClaims = Static<typeof participantTokenClaimsSchema>;

/** Verifies a participant token with the fake LiveKit secret and returns its identity and grants. */
export async function readParticipantToken(token: string): Promise<ParticipantTokenClaims> {
  const claims = await new TokenVerifier(
    FAKE_LIVEKIT_CONFIG.apiKey,
    FAKE_LIVEKIT_CONFIG.apiSecret,
  ).verify(token);

  if (!Value.Check(participantTokenClaimsSchema, claims)) {
    throw new Error(`Unexpected LiveKit token claims: ${JSON.stringify(claims)}`);
  }

  return claims;
}
