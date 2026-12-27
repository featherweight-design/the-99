// Which deck needs it most? stands the card beside the answer, on the committed data.
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { cardDetailCopy } from "../../../lib/copy/card-carousel";
import { formatCents } from "../../../lib/decks/price";
import { projected } from "../../../lib/demo/projected";
import { DemoProviders } from "./demo-providers";
import { StepWhich } from "./demo-step-buy";

afterEach(cleanup);

const data = projected()!;

describe("StepWhich", () => {
  it("draws the card the read is about, with its price, and a press opens it", () => {
    const onOpen = vi.fn();
    render(<DemoProviders onOpen={() => {}} onClose={() => {}} openOracleId={null}><StepWhich data={data} onOpenCard={onOpen} /></DemoProviders>);
    const card = within(screen.getByTestId("demo-fits-card")).getByRole("button", { name: cardDetailCopy.triggerAria(data.fits.name) });
    expect(within(screen.getByTestId("demo-fits-card")).getByText(formatCents(data.fits.shown.price!.fact!.cents!))).toBeInTheDocument();
    expect(data.fits.shown.imageUri).toBeTruthy();
    fireEvent.click(card);
    expect(onOpen).toHaveBeenCalledWith(data.fits.card.oracleId, card);
  });
});
