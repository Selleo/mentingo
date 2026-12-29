# Interruptions in Voice Mentor roleplays

## Business Overview

Learners can practise getting to the point when a customer has a specific question. An impatient customer might ask for the monthly cost while a learner is still explaining how setup works. A patient customer may let the learner finish the same explanation.

This is an opt-in local experiment in English and Polish. It explores whether a roleplay can respond to the character's goal during a conversation. It does not award a score for being interrupted.

## Who Uses It

- Learners practise responding to a customer who wants an answer or has already heard enough to make a decision.
- Course creators describe the character, their priorities and the constraints of the conversation in the existing roleplay configuration.

## Feature Functions

- Ask again for an unanswered detail during a long explanation.
- Act on a clear answer while the learner continues speaking.
- Keep the words the character heard in the conversation.
- Let the learner speak again after the interrupted sentence ends.
- Continue with normal turn-taking when the local feature is unavailable.

## End-User Value

A learner can practise handling pressure, clarifying a price or adapting to a change of topic. A technically correct explanation can still leave the customer's immediate question unanswered.

## How It Works

The learner starts a voice conversation with a roleplay character as usual. The character's role, goal, constraints and recent dialogue help the local voice service decide whether to speak. This version focuses on the monthly price and the number of people covered by an offer.

If the character takes the floor, the visible learner message ends at the words heard so far. The mentor responds in character. The browser continues to listen locally for the end of that stretch of speech and stops sending new audio from it. The learner can start a fresh turn after a break in speech.

A slow reply can arrive after the learner has finished. The experiment can also miss an opportunity or react before a correction. Only the captured portion of an interrupted answer is available to later conversation and feedback.

## Key Technical Context

- The experiment uses the existing authenticated Voice Mentor roleplay flow. It adds no setting to the course editor.
- In the Core API, set `MENTINGO_PROACTIVE_VOICE=true` with a loopback `LUMA_BASE_URL` outside production. A compatible voice service must provide live partial transcripts and ordered browser speech boundaries. Batch transcription after a pause cannot trigger this behavior.
- Core validates the current run, learner and exact transcript prefix before requesting a reply. The additional direction applies to that reply only. The configured language model still generates the words.
- The browser accepts the transfer only for the corresponding speech boundary. Muting, restarting and ordinary learner interruptions retain their own controls. Remove the flag and restart Core to disable the experiment.

## Test Evidence

API tests cover role context, prompt isolation and mismatched or repeated decisions. Browser module tests cover microphone suppression, stale notices and the next speech boundary. Local practice-page replays used the same synthetic recording for different characters in each language. These checks cover message flow and playback timing on a development machine. Real provider timing and bilingual listener judgments remain open.
