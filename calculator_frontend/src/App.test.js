import { render, screen } from "@testing-library/react";
import App from "./App";

test("renders retro calculator header", () => {
  render(<App />);
  expect(screen.getByText(/RETRO CALC/i)).toBeInTheDocument();
});
