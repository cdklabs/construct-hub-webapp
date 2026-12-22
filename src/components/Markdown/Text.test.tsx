import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { A } from "./Text";

describe("A", () => {
  const origin = window.location.origin;

  it.each([
    [`${origin}/packages/@cdklabs/x`, "/packages/@cdklabs/x"],
    [
      `${origin}/packages/@cdklabs/x/v/0.0.15/api/Foo?lang=typescript#bar`,
      "/packages/@cdklabs/x/v/0.0.15/api/Foo?lang=typescript#bar",
    ],
    ["/packages/@cdklabs/y", "/packages/@cdklabs/y"],
    ["https://example.com/docs", "https://example.com/docs"],
  ])("links %s to %s", (href, expected) => {
    render(
      <MemoryRouter initialEntries={["/packages/@cdklabs/x/v/0.0.15"]}>
        <A href={href}>link</A>
      </MemoryRouter>
    );

    expect(screen.getByRole("link")).toHaveAttribute("href", expected);
  });
});
