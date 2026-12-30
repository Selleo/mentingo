import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { renderWith } from "~/utils/testUtils";

import { LEARNING_HANDLES } from "../../../../e2e/data/learning/handles";

import { LessonEditors } from "./LessonEditors";

vi.mock("~/api/queries", () => ({ useCurrentUser: () => ({ data: { id: "me" } }) }));

const editor = (id: string, firstName: string, tabs = 1) => ({
  id,
  firstName,
  lastName: "Nowak",
  profilePictureUrl: null,
  tabs,
});
const me = editor("me", "Me");

describe("LessonEditors", () => {
  it("shows nothing while the author is alone in one tab", () => {
    renderWith().render(<LessonEditors editors={[me]} />);
    expect(screen.queryByTestId(LEARNING_HANDLES.INLINE_PRESENCE)).not.toBeInTheDocument();
  });

  it("does not present the author's second tab as another person", () => {
    renderWith().render(<LessonEditors editors={[{ ...me, tabs: 2 }]} />);
    expect(
      screen.getByRole("button", { name: "You have this lesson open in another tab" }),
    ).toBeInTheDocument();
  });

  it("names the other person", () => {
    renderWith().render(<LessonEditors editors={[me, editor("1", "Anna", 2)]} />);
    expect(screen.getByRole("button", { name: "Also editing: Anna Nowak" })).toBeInTheDocument();
    expect(screen.getByText("AN")).toBeInTheDocument();
  });

  it("shortens a longer list", () => {
    const others = ["Anna", "Marek", "Ola", "Jan", "Ewa"].map((name) => editor(name, name));
    renderWith().render(<LessonEditors editors={[me, ...others]} />);
    expect(
      screen.getByRole("button", {
        name: "Also editing: Anna Nowak, Marek Nowak, Ola Nowak, Jan Nowak, Ewa Nowak",
      }),
    ).toBeInTheDocument();
    expect(screen.getByText("+2")).toBeInTheDocument();
  });
});
