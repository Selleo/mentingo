import { createRemixStub } from "@remix-run/testing";
import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";

import { GlobalSearchResultRow } from "./GlobalSearchResultRow";

it("renders file evidence and passages as escaped plain text", async () => {
  const RemixStub = createRemixStub([
    {
      path: "/",
      Component: () => (
        <GlobalSearchResultRow
          to="/articles/1"
          onSelect={() => undefined}
          leading={null}
          title="Expenses"
          typeLabel="Article"
          isActive={false}
          matchedAttachmentFileName="policy.pdf"
          matchedPassage="<script>safe text</script>"
          showPassage
        />
      ),
    },
  ]);
  const { container } = render(<RemixStub />);
  expect(await screen.findByText("policy.pdf")).toBeInTheDocument();
  expect(screen.getByText("<script>safe text</script>")).toBeInTheDocument();
  expect(container.querySelector("script")).toBeNull();
});

it("links a transcript hit to its cue and shows the spoken text in keyword mode", async () => {
  const RemixStub = createRemixStub([
    {
      path: "/",
      Component: () => (
        <GlobalSearchResultRow
          to="/course/1/lesson/2"
          onSelect={() => undefined}
          leading={null}
          title="Conversation"
          typeLabel="Lesson"
          isActive={false}
          matchedAttachmentFileName="video.mov"
          matchedVideo={{ resourceId: "video-id", startMs: 49960 }}
          matchedPassage="Czy możemy już zacząć?"
          showPassage={false}
        />
      ),
    },
  ]);
  render(<RemixStub />);
  expect((await screen.findByText("CC · 00:49")).closest("a")).toHaveAttribute(
    "href",
    "/course/1/lesson/2?video=video-id&startMs=49960",
  );
  expect(screen.getByText("Czy możemy już zacząć?")).toBeInTheDocument();
});
