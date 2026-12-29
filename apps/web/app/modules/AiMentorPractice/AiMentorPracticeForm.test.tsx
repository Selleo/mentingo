import { screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { renderWith } from "~/utils/testUtils";

import { AI_MENTOR_PRACTICE_HANDLES } from "../../../e2e/data/ai-mentor-practice/handles";

import { AiMentorPracticeForm } from "./AiMentorPracticeForm";

const today = vi.hoisted(() => ({
  data: null as { id: string } | null,
  isLoading: false,
}));

vi.mock("~/api/queries/useAiMentorPracticeToday", () => ({
  useAiMentorPracticeToday: () => today,
  getAiMentorPracticeTodayQueryKey: () => ["aiMentorPractice", "today"],
}));

const renderForm = () =>
  renderWith({ withQuery: true }).render(
    <MemoryRouter initialEntries={["/ai-mentor/practice/new"]}>
      <Routes>
        <Route path="/ai-mentor/practice/new" element={<AiMentorPracticeForm />} />
        <Route path="/ai-mentor/practice/practice-1" element={<p>existing practice</p>} />
      </Routes>
    </MemoryRouter>,
  );

describe("AiMentorPracticeForm", () => {
  beforeEach(() => {
    today.data = null;
    today.isLoading = false;
  });

  it("asks for a scenario when there is no practice today", () => {
    renderForm();

    expect(screen.getByTestId(AI_MENTOR_PRACTICE_HANDLES.FORM)).toBeInTheDocument();
  });

  it("opens today's practice instead of a form whose text would be discarded", () => {
    today.data = { id: "practice-1" };
    renderForm();

    expect(screen.getByText("existing practice")).toBeInTheDocument();
  });

  it("does not show the form before it knows about today's practice", () => {
    today.isLoading = true;
    renderForm();

    expect(screen.queryByTestId(AI_MENTOR_PRACTICE_HANDLES.FORM)).not.toBeInTheDocument();
  });
});
