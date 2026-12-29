import { render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { describe, expect, it } from "vitest";
import { routes } from "./routes";

describe("app routes", () => {
  it("renders the placeholder home page at /", () => {
    render(<RouterProvider router={createMemoryRouter(routes, { initialEntries: ["/"] })} />);

    expect(screen.getByRole("heading", { name: "Pedidos mayoristas" })).toBeInTheDocument();
  });
});
