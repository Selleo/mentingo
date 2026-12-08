import { VOICE_ACTION, VOICE_SOCKET_EVENT } from "@repo/shared";
import { match } from "ts-pattern";

import { AiRuntimeService } from "src/ai/services/ai-runtime.service";
import {
  getAudioDataKey,
  getAudioMetaKey,
  getAudioTranscriptKey,
} from "src/audio/constants/audio.constants";
import { REDIS_CLIENT } from "src/redis";
import { dbAls } from "src/storage/db/db-als.store";

import { createE2ETest } from "../../../test/create-e2e-test";
import { createUserFactory } from "../../../test/factory/user.factory";
import { cookieFor, truncateAllTables } from "../../../test/helpers/test-helpers";
import {
  connectVoiceSocket,
  listenForVoiceSockets,
  waitUntil,
  type VoiceSocket,
} from "../../../test/helpers/voice-sockets";

import {
  EMPTY_TRANSCRIPT_CASES,
  MISSING_RECORDING_CASES,
  MISSING_RECORDING_STARTS,
  PROVIDER_OUTCOMES,
  RECORDING_FORMATS,
  SPOKEN_TRANSCRIPT,
  UNSUPPORTED_VOICE_ACTION,
} from "./audio-transcription.scenarios";

import type { INestApplication } from "@nestjs/common";
import type { DatabasePg, UUIDType } from "src/common";
import type { RedisClient } from "src/redis";

type ProviderOutcome = (typeof PROVIDER_OUTCOMES)[keyof typeof PROVIDER_OUTCOMES];
type MissingRecordingStart =
  (typeof MISSING_RECORDING_STARTS)[keyof typeof MISSING_RECORDING_STARTS];

type TranscribedRecording = { tenantId: string | undefined; audio: Buffer };

const SPEAKER_PASSWORD = "Audio-transcription-e2e-1!";
const WAV_HEADER_BYTES = 44;

describe("Audio transcription over voice sockets (e2e)", () => {
  let app: INestApplication;
  let db: DatabasePg;
  let dbAdmin: DatabasePg;
  let tenantId: UUIDType;
  let apiOrigin: string;
  let redisClient: RedisClient;
  let runInTenant: <T>(work: () => Promise<T>) => Promise<T>;
  let transcribeDictation: jest.SpiedFunction<AiRuntimeService["transcribeDictation"]>;
  let transcribedRecordings: TranscribedRecording[];
  const openSockets: VoiceSocket[] = [];

  beforeAll(async () => {
    const e2e = await createE2ETest({ useDbProxy: true, useOrderedVoiceSockets: true });

    app = e2e.app;
    db = e2e.db;
    dbAdmin = e2e.dbAdmin;
    tenantId = e2e.defaultTenantId;
    runInTenant = (work) => e2e.runAsTenant(e2e.defaultTenantId, work);
    redisClient = app.get(REDIS_CLIENT);
    apiOrigin = await listenForVoiceSockets(app);
    transcribeDictation = jest.spyOn(app.get(AiRuntimeService), "transcribeDictation");
  });

  /** Records what reached the transcription provider and answers with `SPOKEN_TRANSCRIPT`. */
  const answerWithTranscript = () =>
    transcribeDictation.mockImplementation(async ({ file }) => {
      transcribedRecordings.push({
        tenantId: dbAls.getStore()?.tenantId,
        audio: Buffer.from(await file.arrayBuffer()),
      });

      return { text: SPOKEN_TRANSCRIPT };
    });

  beforeEach(async () => {
    transcribedRecordings = [];
    transcribeDictation.mockReset();
    answerWithTranscript();
    await truncateAllTables(dbAdmin, db);
  });

  afterEach(async () => {
    for (const socket of openSockets.splice(0)) socket.disconnect();
    await truncateAllTables(dbAdmin, db);
  });

  afterAll(async () => {
    transcribeDictation.mockRestore();
    await app.close();
  });

  const arrangeSpeakerSocket = async () => {
    const speaker = await runInTenant(() =>
      createUserFactory(db)
        .withCredentials({ password: SPEAKER_PASSWORD })
        .withUserSettings(db)
        .create({ tenantId }),
    );
    const socket = await connectVoiceSocket(apiOrigin, await cookieFor(speaker, app));
    openSockets.push(socket);

    return socket;
  };

  const startTranscript = (
    socket: VoiceSocket,
    stream: { sampleRate: number; channels: number } = { sampleRate: 16_000, channels: 1 },
  ) =>
    socket.send(VOICE_SOCKET_EVENT.START_AUDIO, {
      voiceAction: VOICE_ACTION.TRANSCRIPT,
      meta: { sr: stream.sampleRate, channels: stream.channels, format: "pcm_s16le" },
    });

  const sendPcmChunk = (socket: VoiceSocket, seq: number, bytes: Buffer) =>
    socket.send(VOICE_SOCKET_EVENT.AUDIO_CHUNK, {
      meta: { seq, sr: 16_000, samples: bytes.length / 2, ts_ms: seq * 20 },
      bytes,
    });

  const findStoredRecordingKeys = async (sessionId: string) => {
    const keys = [
      getAudioMetaKey(sessionId),
      getAudioDataKey(sessionId),
      getAudioTranscriptKey(sessionId),
    ];
    const existing = await Promise.all(keys.map((key) => redisClient.exists(key)));

    return keys.filter((_key, index) => existing[index] > 0);
  };

  const readWav = (wav: Buffer) => ({
    riff: wav.subarray(0, 4).toString("ascii"),
    format: wav.subarray(8, 12).toString("ascii"),
    channels: wav.readUInt16LE(22),
    sampleRate: wav.readUInt32LE(24),
    bitsPerSample: wav.readUInt16LE(34),
    pcm: wav.subarray(WAV_HEADER_BYTES),
  });

  const arrangeProviderOutcome = (outcome: ProviderOutcome) =>
    match(outcome)
      .with(PROVIDER_OUTCOMES.FAILS, () =>
        transcribeDictation.mockRejectedValue(new Error("Transcription provider is unavailable")),
      )
      .with(PROVIDER_OUTCOMES.RETURNS_NO_TEXT, () =>
        transcribeDictation.mockResolvedValue(undefined),
      )
      .exhaustive();

  const expectedEmptyTranscriptMessage = (outcome: ProviderOutcome) =>
    match(outcome)
      .with(PROVIDER_OUTCOMES.FAILS, () => ({ voiceAction: VOICE_ACTION.TRANSCRIPT }))
      .with(PROVIDER_OUTCOMES.RETURNS_NO_TEXT, () => ({
        payload: "",
        voiceAction: VOICE_ACTION.TRANSCRIPT,
      }))
      .exhaustive();

  const startWithoutRecording = (socket: VoiceSocket, start: MissingRecordingStart) =>
    match(start)
      .with(MISSING_RECORDING_STARTS.NONE, () => undefined)
      .with(MISSING_RECORDING_STARTS.WITHOUT_METADATA, () =>
        socket.send(VOICE_SOCKET_EVENT.START_AUDIO, { voiceAction: VOICE_ACTION.TRANSCRIPT }),
      )
      .exhaustive();

  it("transcribes the recorded speech in the speaker's tenant and clears the recording", async () => {
    const socket = await arrangeSpeakerSocket();
    const firstChunk = Buffer.from([1, 0, 2, 0, 3, 0, 4, 0]);
    const secondChunk = Buffer.from([5, 0, 6, 0]);

    startTranscript(socket);
    await socket.waitForMessage(VOICE_SOCKET_EVENT.AUDIO_STARTED);
    sendPcmChunk(socket, 1, firstChunk);
    sendPcmChunk(socket, 2, secondChunk);
    socket.send(VOICE_SOCKET_EVENT.STOP_AUDIO);

    expect(await socket.waitForMessage(VOICE_SOCKET_EVENT.STOP_AUDIO)).toEqual({
      payload: SPOKEN_TRANSCRIPT,
      voiceAction: VOICE_ACTION.TRANSCRIPT,
    });
    expect(transcribedRecordings).toHaveLength(1);
    expect(transcribedRecordings[0].tenantId).toBe(tenantId);
    expect(readWav(transcribedRecordings[0].audio)).toEqual({
      riff: "RIFF",
      format: "WAVE",
      channels: 1,
      sampleRate: 16_000,
      bitsPerSample: 16,
      pcm: Buffer.concat([firstChunk, secondChunk]),
    });
    expect(await findStoredRecordingKeys(socket.sessionId)).toEqual([]);
  });

  it.each(RECORDING_FORMATS)(
    "describes a $label recording with the stream's own sample rate and channels",
    async ({ sampleRate, channels }) => {
      const socket = await arrangeSpeakerSocket();

      startTranscript(socket, { sampleRate, channels });
      sendPcmChunk(socket, 1, Buffer.from([9, 0, 8, 0]));
      socket.send(VOICE_SOCKET_EVENT.STOP_AUDIO);
      await socket.waitForMessage(VOICE_SOCKET_EVENT.STOP_AUDIO);

      expect(readWav(transcribedRecordings[0].audio)).toMatchObject({ sampleRate, channels });
    },
  );

  it("drops a chunk that arrives after a later one", async () => {
    const socket = await arrangeSpeakerSocket();
    const laterChunk = Buffer.from([7, 0, 7, 0]);

    startTranscript(socket);
    sendPcmChunk(socket, 2, laterChunk);
    sendPcmChunk(socket, 1, Buffer.from([1, 0, 1, 0]));
    socket.send(VOICE_SOCKET_EVENT.STOP_AUDIO);
    await socket.waitForMessage(VOICE_SOCKET_EVENT.STOP_AUDIO);

    expect(readWav(transcribedRecordings[0].audio).pcm).toEqual(laterChunk);
  });

  it.each(EMPTY_TRANSCRIPT_CASES)("$behaviour", async ({ providerOutcome }) => {
    const socket = await arrangeSpeakerSocket();
    arrangeProviderOutcome(providerOutcome);

    startTranscript(socket);
    sendPcmChunk(socket, 1, Buffer.from([1, 0, 2, 0]));
    socket.send(VOICE_SOCKET_EVENT.STOP_AUDIO);

    expect(await socket.waitForMessage(VOICE_SOCKET_EVENT.STOP_AUDIO)).toEqual(
      expectedEmptyTranscriptMessage(providerOutcome),
    );
    expect(await findStoredRecordingKeys(socket.sessionId)).toEqual([]);
  });

  it("finishes a recording without speech without calling the provider", async () => {
    const socket = await arrangeSpeakerSocket();

    startTranscript(socket);
    socket.send(VOICE_SOCKET_EVENT.STOP_AUDIO);

    expect(await socket.waitForMessage(VOICE_SOCKET_EVENT.STOP_AUDIO)).toEqual({
      voiceAction: VOICE_ACTION.TRANSCRIPT,
    });
    expect(transcribeDictation).not.toHaveBeenCalled();
  });

  it.each(MISSING_RECORDING_CASES)("$behaviour", async ({ start }) => {
    const socket = await arrangeSpeakerSocket();

    startWithoutRecording(socket, start);
    socket.send(VOICE_SOCKET_EVENT.STOP_AUDIO);

    expect(await socket.waitForMessage(VOICE_SOCKET_EVENT.STOP_AUDIO)).toEqual({
      error: "Missing voiceAction",
      voiceAction: null,
    });
    expect(socket.messagesOf(VOICE_SOCKET_EVENT.AUDIO_STARTED)).toEqual([]);
  });

  it("refuses a voice action the server does not support", async () => {
    const socket = await arrangeSpeakerSocket();

    socket.send(VOICE_SOCKET_EVENT.START_AUDIO, {
      voiceAction: UNSUPPORTED_VOICE_ACTION,
      meta: { sr: 16_000, channels: 1, format: "pcm_s16le" },
    });

    expect(await socket.waitForMessage(VOICE_SOCKET_EVENT.STOP_AUDIO)).toEqual({
      error: "Unsupported action",
      voiceAction: UNSUPPORTED_VOICE_ACTION,
    });
    expect(await findStoredRecordingKeys(socket.sessionId)).toEqual([]);
  });

  it("discards a cancelled recording", async () => {
    const socket = await arrangeSpeakerSocket();

    startTranscript(socket);
    sendPcmChunk(socket, 1, Buffer.from([1, 0, 2, 0]));
    socket.send(VOICE_SOCKET_EVENT.CANCEL_AUDIO);

    expect(await socket.waitForMessage(VOICE_SOCKET_EVENT.SESSION_METADATA_CLEARED)).toEqual({
      clientId: socket.sessionId,
    });
    socket.send(VOICE_SOCKET_EVENT.STOP_AUDIO);
    expect(await socket.waitForMessage(VOICE_SOCKET_EVENT.STOP_AUDIO)).toEqual({
      error: "Missing voiceAction",
      voiceAction: null,
    });
    expect(transcribeDictation).not.toHaveBeenCalled();
  });

  it("clears an unfinished recording when the speaker disconnects", async () => {
    const socket = await arrangeSpeakerSocket();

    startTranscript(socket);
    await socket.waitForMessage(VOICE_SOCKET_EVENT.AUDIO_STARTED);
    sendPcmChunk(socket, 1, Buffer.from([1, 0, 2, 0]));
    await waitUntil(
      async () => (await redisClient.exists(getAudioDataKey(socket.sessionId))) > 0,
      "the chunk to be stored",
    );
    socket.disconnect();

    await waitUntil(
      async () => (await findStoredRecordingKeys(socket.sessionId)).length === 0,
      "the recording to be cleared",
    );
    expect(transcribeDictation).not.toHaveBeenCalled();
  });

  it("disconnects a socket without a session before it can record", async () => {
    const socket = await connectVoiceSocket(apiOrigin);
    openSockets.push(socket);

    await socket.waitForDisconnect();
    expect(socket.received).toEqual([]);
  });
});
