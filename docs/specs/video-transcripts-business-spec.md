# Video captions and transcripts

## Business Overview

Learners can follow speech as captions, read the recording at their own pace or find a specific explanation in an uploaded video. Authors can correct the wording once for everyone using the same library item.

## Key Functions

- Turn captions on in the player and open the searchable transcript below it.
- Select a timestamp to revisit the explanation. Skipped time does not count as watched.
- Review the video alongside the transcript, correct text or import a replacement VTT or SRT file.
- Open an eligible video passage from a global search result.

## End-User Value

People can follow training without sound, revisit difficult passages and find relevant material without watching an entire lesson again.

## How It Works

When speech transcription is configured, new uploads start caption generation automatically once the video finishes processing. The editor shows when it is waiting for the video, generating captions or translating them. Authors can leave the editor while this runs and retry a failed generation. Without speech transcription configured, authors can still import captions. Authors can request generation for an existing recording or upload subtitles themselves, in the curriculum builder or under the video on the lesson page. Caption changes apply when the author saves them in the captions window, separately from the lesson's autosave. They can correct the wording and download a WebVTT file. Saving edits affects every use of that resource and requires authority to edit all linked content. A competing update requires the author to refresh before saving again.

Captions are also available for videos uploaded before this feature, in lessons, news and articles. Authors do not need to upload or insert them again, but need to request generation or import captions.

Captions belong to the resource, and all versions of a course use the same resource. A new course version therefore starts with the captions its video already has. Captions are not part of a draft: a correction made while editing a draft reaches learners on the published version immediately, and discarding the draft does not undo it.

Course versions created before resources were shared may hold their own copy of a video. Each copy keeps separate captions, so editing one leaves the other unchanged.

With a key configured, new captions and saved corrections or imports automatically produce Polish and English tracks. A recording in one of these languages keeps its original and adds the other language. For mixed conversations, Original preserves language changes while Polish and English each cover the entire recording. The same timestamps apply across tracks. Learners can choose their caption language and independently read, search or copy a transcript in either language.

Authors can request translations for existing captions, preview and download individual language tracks, and edit the original to regenerate translations. The original remains available during processing or if translation fails. Speaker identification and descriptions of non-speech sounds are outside this version. Third-party embeds retain their own controls.

Search uses the current recording in the relevant content language and respects access to the parent lesson, article or news item. There may be a delay while indexing catches up after changes.

## Key Technical Context

- Mentingo uses the organization’s OpenAI key first and falls back to the server key. Without either key, authors can still import, edit and play captions. A failed background job leaves playback available. Automatic processing supports recordings up to six hours with known duration.
- Mentingo uses the same transcript for Bunny and S3 video playback. Only the extracted audio is sent to OpenAI for transcription. Caption translation and search indexing each use Luma when enabled for that task, with OpenAI as fallback when available. Translated tracks do not create extra global search results.
- Imported subtitles can be translated and indexed with Luma alone. Original captions use the same embedding routing as search queries. Semantic matching requires compatible query and transcript embedding models. Keyword matching remains available for indexed captions.

## Test Evidence

Focused checks cover subtitle conversion, timing, silence filtering and searchable passages. The video caption scenarios in the Core evaluation runbook check Polish and English speech, mixed-language translation and instruction-like dialogue. Live provider accuracy, cross-tenant access, shared editing and playback with real media require integration verification.
