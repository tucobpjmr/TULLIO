import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { DateTimePicker } from "../../components/ui/DateTimePicker.jsx";

// Bug del 13 dicembre: su un campo vuoto il giorno di oggi appare già marcato
// nella griglia. Chi voleva una scadenza in giornata cambiava solo l'ora e
// premeva OK: il picker emetteva null e la task nasceva senza scadenza, col
// toast di creazione riuscita.

const apri = () => fireEvent.click(screen.getByText("gg/mm/aaaa --:--"));
const scegliOra = (h, m) => {
  fireEvent.change(screen.getByLabelText("Ora"), { target: { value: h } });
  fireEvent.change(screen.getByLabelText("Minuti"), { target: { value: m } });
};
const oggiAlle = (h, m) => { const d = new Date(); d.setHours(h, m, 0, 0); return d.toISOString(); };

describe("DateTimePicker — solo ora, nessun giorno cliccato", () => {
  it("OK con la sola ora cambiata salva oggi a quell'ora", () => {
    const onChange = vi.fn();
    render(<DateTimePicker value={null} onChange={onChange} />);
    apri();
    scegliOra("22", "00");
    fireEvent.click(screen.getByRole("button", { name: "OK" }));
    expect(onChange).toHaveBeenCalledWith(oggiAlle(22, 0));
  });

  it("anche uscendo col click fuori dal pannello", () => {
    const onChange = vi.fn();
    render(<DateTimePicker value={null} onChange={onChange} />);
    apri();
    scegliOra("22", "30");
    fireEvent.mouseDown(document.body);
    expect(onChange).toHaveBeenCalledWith(oggiAlle(22, 30));
  });

  it("aprire e chiudere senza toccare nulla non inventa una data", () => {
    const onChange = vi.fn();
    render(<DateTimePicker value={null} onChange={onChange} />);
    apri();
    fireEvent.mouseDown(document.body);
    expect(onChange).not.toHaveBeenCalled();
  });
});
