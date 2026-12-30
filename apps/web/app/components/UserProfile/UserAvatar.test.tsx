import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { UserAvatar } from "./UserAvatar";

vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

describe("UserAvatar", () => {
  it.each([
    ["Ola Nowak", "ON"],
    ["Anna Maria Kowalska", "AK"],
    ["Cher", "C"],
    ["", ""],
  ])("shows initials for %j without a picture", (userName, initials) => {
    render(<UserAvatar userName={userName} />);

    expect(screen.getByRole("img")).toHaveTextContent(initials);
  });
});
