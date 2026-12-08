export const LEARNER_UTTERANCE = "How should I open the negotiation?";

export const MENTOR_REPLY_DELTAS = ["Start by ", "asking what ", "they need."];

export const MENTOR_REPLY = "Start by asking what they need.";

export const MENTOR_TURN_FAILURES = {
  PROVIDER_FAILS: "providerFails",
  ENROLMENT_REVOKED: "enrolmentRevoked",
} as const;

export const MENTOR_TURN_FAILURE_CASES = [
  {
    behaviour: "ends the turn with an error when the mentor provider fails",
    failure: MENTOR_TURN_FAILURES.PROVIDER_FAILS,
  },
  {
    behaviour: "stops answering a learner who lost access to the lesson mid-session",
    failure: MENTOR_TURN_FAILURES.ENROLMENT_REVOKED,
  },
] as const;
