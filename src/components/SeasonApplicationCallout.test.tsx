import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SeasonApplicationCallout } from "./SeasonApplicationCallout";

vi.mock("convex/react", () => ({
  useQuery: vi.fn(),
}));

describe("SeasonApplicationCallout", () => {
  it("shows a welcoming open-applications callout with year and CTA to /apply", () => {
    render(
      <SeasonApplicationCallout
        context="dashboard"
        year="2027"
        campName="DeMentha"
        applicationsOpen={true}
      />
    );

    expect(
      screen.getByRole("heading", { name: /2027 applications are open!/i })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /start 2027 application/i })
    ).toHaveAttribute("href", "/apply");
  });

  it("shows an opening-soon message when applications are closed", () => {
    render(
      <SeasonApplicationCallout
        context="profile"
        year="2027"
        campName="DeMentha"
        applicationsOpen={false}
      />
    );

    expect(
      screen.getByRole("heading", { name: /2027 applications aren't open yet/i })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /start 2027 application/i })
    ).not.toBeInTheDocument();
  });
});
