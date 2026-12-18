import { rewriteBlankAnswerIds } from "./fill-in-the-blanks.utils";

const FIRST_SOURCE_ID = "482d7005-7699-49ac-9086-20eb66ea1e17";
const SECOND_SOURCE_ID = "dddad8a2-1481-4d0b-b430-f42b7306f8be";
const THIRD_SOURCE_ID = "377b160c-7acd-405b-967c-d800cfcac9e6";
const FIRST_TARGET_ID = "e5e071ac-5a36-5482-a1ae-3596667f985c";
const SECOND_TARGET_ID = "9cd4d29b-92a8-5574-a928-d193eacac968";
const THIRD_TARGET_ID = "fe8bb3a9-27e0-5909-a1fe-d06f2f42785d";

const ID_MAP = new Map([
  [FIRST_SOURCE_ID, FIRST_TARGET_ID],
  [SECOND_SOURCE_ID, SECOND_TARGET_ID],
  [THIRD_SOURCE_ID, THIRD_TARGET_ID],
]);

describe("rewriteBlankAnswerIds", () => {
  it("rewrites every unclosed blank marker and keeps the rest of the text as stored", () => {
    const content = `<strong>Match:</strong><br />Laptop → <blank-answer-${FIRST_SOURCE_ID}><br />Network → <blank-answer-${SECOND_SOURCE_ID}><br />Alert → <blank-answer-${THIRD_SOURCE_ID}>`;

    expect(rewriteBlankAnswerIds(content, ID_MAP)).toBe(
      `<strong>Match:</strong><br />Laptop → <blank-answer-${FIRST_TARGET_ID}><br />Network → <blank-answer-${SECOND_TARGET_ID}><br />Alert → <blank-answer-${THIRD_TARGET_ID}>`,
    );
  });

  it("rewrites closed markers and blank-answer-id elements", () => {
    const content = `<p><blank-answer-${FIRST_SOURCE_ID}>word</blank-answer-${FIRST_SOURCE_ID}> and <blank-answer-id> ${SECOND_SOURCE_ID} </blank-answer-id></p>`;

    expect(rewriteBlankAnswerIds(content, ID_MAP)).toBe(
      `<p><blank-answer-${FIRST_TARGET_ID}>word</blank-answer-${FIRST_TARGET_ID}> and <blank-answer-id> ${SECOND_TARGET_ID} </blank-answer-id></p>`,
    );
  });

  it("leaves markers without a mapped ID unchanged", () => {
    const unmappedId = "6105afb1-4a10-4382-93a8-8535545e4d3f";
    const content = `<blank-answer-${unmappedId}>`;

    expect(rewriteBlankAnswerIds(content, ID_MAP)).toBe(content);
  });
});
