import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { A } from "./Text";

describe("A", () => {
  it.each([
    "/packages/@cdklabs/x",
    "/packages/@cdklabs/x/v/0.0.15/api/Foo?lang=typescript#bar",
  ])("links a same-origin absolute URL to %s from the site root", (path) => {
    render(
      <MemoryRouter initialEntries={["/packages/@cdklabs/x/v/0.0.15"]}>
        <A href={`${window.location.origin}${path}`}>link</A>
      </MemoryRouter>
    );

    expect(screen.getByRole("link")).toHaveAttribute("href", path);
  });
});
