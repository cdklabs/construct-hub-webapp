import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { A } from "./Text";

const renderLink = (href: string, route: string) =>
  render(
    <MemoryRouter initialEntries={[route]}>
      <A href={href}>link</A>
    </MemoryRouter>
  );

describe("A", () => {
  const versionPage = "/packages/@cdklabs/x/v/0.0.15";
  const origin = window.location.origin;

  it("resolves a same-origin absolute link from the site root, not the current route", () => {
    renderLink(`${origin}/packages/@cdklabs/x`, versionPage);

    expect(screen.getByRole("link")).toHaveAttribute(
      "href",
      "/packages/@cdklabs/x"
    );
  });

  it("keeps the query and hash of a same-origin absolute link", () => {
    renderLink(
      `${origin}/packages/@cdklabs/x/v/0.0.15/api/Foo?lang=typescript#bar`,
      versionPage
    );

    expect(screen.getByRole("link")).toHaveAttribute(
      "href",
      "/packages/@cdklabs/x/v/0.0.15/api/Foo?lang=typescript#bar"
    );
  });

  it("renders an external absolute link as an external link", () => {
    renderLink("https://example.com/docs", versionPage);

    const link = screen.getByRole("link");
    expect(link).toHaveAttribute("href", "https://example.com/docs");
    expect(link).toHaveAttribute("target", "_blank");
  });

  it("resolves a relative link as before", () => {
    renderLink("/packages/@cdklabs/y", versionPage);

    expect(screen.getByRole("link")).toHaveAttribute(
      "href",
      "/packages/@cdklabs/y"
    );
  });
});
