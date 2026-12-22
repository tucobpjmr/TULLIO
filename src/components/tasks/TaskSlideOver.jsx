// ─── TASK SLIDE OVER ─────────────────────────────────────────────────────────
// Estratto dal monolite (Step P Phase 2f).
//
// Il pannello fa UNA cosa: i campi del task — bozza locale, commit al blur, un
// solo UPDATE_TASK per modifica. Gli altri tre lavori che ospitava hanno un
// file ciascuno (M-5, audit del 25 agosto): TaskAssegnatari.jsx e
// TaskCommenti.jsx sono usciti con il proprio stato — il menu aperto, il testo
// digitato — che finché stava qui faceva ri-renderizzare l'intero pannello a
// ogni carattere; TaskAttachments.jsx e TaskHistoryPanel.jsx erano già fuori e
// si caricano da sé i propri dati.
import { useState, useEffect, useRef, memo } from "react";
import { useViewport } from "../ui/Viewport.jsx";
import { PriorityBadge } from "../ui/PriorityBadge.jsx";
import { CategoryChip } from "../ui/CategoryChip.jsx";
import { Icona } from "../ui/Icona.jsx";
import { STATUSES, STATUS_LABELS, PRIORITIES } from "../../lib/taskConstants.js";
import { formatDate, formatTime, isOverdue, clientContact } from "../../lib/taskUtils.js";
import { useAppData } from "../../state/AppDataContext.jsx";
import { useClients } from "../../state/ClientsContext.jsx";
import { DateTimePicker } from "../ui/DateTimePicker.jsx";
import { ContactText } from "../ui/ContactText.jsx";
import { useClientSuggestions, ClientSuggestions } from "../ui/ClientAutocomplete.jsx";
import { Z } from "../../styles/tokens.js";

import { TaskAssegnatari } from "./TaskAssegnatari.jsx";
import { TaskCommenti } from "./TaskCommenti.jsx";
import { TaskAttachments } from "./TaskAttachments.jsx";
import { TaskHistoryPanel } from "./TaskHistoryPanel.jsx";
import { useConfirm } from "../../state/ConfirmContext.jsx";
import * as stiliComuni from "../../styles/common.js";
import {
  boxF11Bold, boxF13R8, boxF13Text, boxF13White, boxF18Bold, colFlex1Gap20,
  rowGap8Mb8, rowStartBetween, txtF18Bold,
} from "./taskSlideOverStyles.js";
import { useDispatch } from "../../state/DispatchContext.jsx";
import { attivaConTastiera, conTastiera } from "../../lib/a11y.js";
import { SalvatoInLinea } from "../ui/SalvatoInLinea.jsx";
import { FieldError, ariaCampo } from "../ui/FieldError.jsx";
import { useCampiSalvati } from "./useCampiSalvati.js";
import { useTrappolaFocus } from "../../hooks/useTrappolaFocus.js";
import { apriModale, chiudiModale, inCima } from "../ui/pilaModali.js";

// I campi testo con bozza locale (commit al blur). Vedi A-2 più sotto.
const CAMPI_BOZZA = ["title", "client", "praticaRef", "contact", "description"];

export const TaskSlideOver = memo(function TaskSlideOver({ task }) {
  const dispatch = useDispatch();
  const conferma = useConfirm();
  const { isMobile } = useViewport();
  const {
    categories, getMember, getAssignableTeam, io,
  } = useAppData();
  // L'anagrafica arriva dal contesto, non come prop (ST-11): era `state.clients
  // || []` sul call site, cioè un array NUOVO a ogni render quando l'anagrafica
  // è vuota — bastava a disinnescare il `memo` di un componente lazy e pesante
  // come questo. Il default vive nel provider, una volta sola.
  const clients = useClients();
  // Bozza locale dei campi testo: si scrive in locale e si persiste al blur
  // (un solo UPDATE_TASK per modifica, non a ogni tasto → niente toast a raffica
  // né un round-trip DB per carattere). I select/data persistono subito.
  const [draft, setDraft] = useState({ title: "", client: "", praticaRef: "", contact: "", description: "" });
  // B-1 dell'analisi UX del 15 novembre: il titolo svuotato tornava al valore
  // precedente senza una parola. Ora lo si dice sotto il campo.
  // Legato all'id: il pannello resta montato passando da un task all'altro.
  const [avviso, impostaAvviso] = useState({ id: null, testo: "" });
  const avvisoTitolo = avviso.id === task?.id ? avviso.testo : "";

  // ─── A-2 dell'audit del 4 novembre · i campi TOCCATI ──────────────────────
  // La bozza si riallineava solo all'apertura di un task diverso. Se intanto un
  // collega cambiava un campo (arriva via realtime in `task`), la bozza restava
  // col valore vecchio, e bastava entrare e uscire dal campo — o chiudere il
  // pannello col cursore dentro — perché `commitText` vedesse bozza ≠ task e
  // RISCRIVESSE il vecchio valore sopra quello del collega, senza avvisare.
  //
  // Ora si tiene traccia dei campi che l'utente ha davvero modificato: solo
  // quelli si salvano al blur, e solo quelli NON si riallineano quando `task`
  // cambia da fuori — così il testo che si sta digitando resta intatto (era la
  // ragione per cui l'effetto dipendeva solo da `task?.id`).
  //
  // Mappa campo → numero di modifiche, e non un insieme: un campo esce dai
  // «toccati» solo a salvataggio RIUSCITO e solo se nel frattempo non si è
  // digitato altro. Così un salvataggio fallito lascia il testo nel campo
  // (il rollback non lo cancella), e un salvataggio lento non fa dimenticare
  // ciò che si è scritto mentre era in volo.
  const toccati = useRef(new Map());
  const idBozza = useRef(null);
  // Valori primitivi e non `task`: l'oggetto cambia identità a ogni modifica
  // (stato, assegnatari…), mentre qui conta solo che cambi un campo con bozza.
  const {
    id: taskId = null, title: tTitolo, client: tCliente, praticaRef: tPratica,
    contact: tContatto, description: tDescrizione,
  } = task ?? {};
  useEffect(() => {
    if (idBozza.current !== taskId) {
      idBozza.current = taskId;
      toccati.current = new Map();
    }
    const dalTask = {
      title: tTitolo, client: tCliente, praticaRef: tPratica,
      contact: tContatto, description: tDescrizione,
    };
    setDraft(d => {
      let cambiata = false;
      const next = { ...d };
      for (const campo of CAMPI_BOZZA) {
        if (toccati.current.has(campo)) continue;
        const valore = dalTask[campo] || "";
        if (next[campo] !== valore) { next[campo] = valore; cambiata = true; }
      }
      return cambiata ? next : d;
    });
  }, [taskId, tTitolo, tCliente, tPratica, tContatto, tDescrizione]);

  const scriviBozza = (campo, valore) => {
    if (campo === "title" && avviso.testo) impostaAvviso({ id: null, testo: "" });
    toccati.current.set(campo, (toccati.current.get(campo) ?? 0) + 1);
    setDraft(d => ({ ...d, [campo]: valore }));
  };

  // Calcolati PRIMA dell'early return: `useClientSuggestions` è un hook, e un
  // hook dopo un return condizionale cambierebbe l'ordine delle chiamate fra i
  // render (react-hooks/rules-of-hooks). `editable` gli serve come argomento,
  // quindi sale con lui.
  const editable = !!task && io.modificaTask(task);
  const cli = useClientSuggestions(clients, draft.client, { enabled: editable });
  // B-6 dell'analisi del 4 novembre: «Salvato ✓» accanto al campo al posto
  // del toast. Hook anche lui, quindi prima dell'early return.
  const { salvato, segna } = useCampiSalvati();

  // M-4 dell'analisi UX del 15 novembre: il pannello è un dialogo — Esc lo
  // chiude (solo se è in cima alla pila: un calendario aperto ha la
  // precedenza), il fuoco ci entra e ci resta, e alla chiusura torna dov'era.
  // Hook, quindi prima dell'early return.
  const pannelloRef = useRef(null);
  useTrappolaFocus(pannelloRef, !!task);
  const chiudiRef = useRef(null);
  chiudiRef.current = () => {
    // ⚠️ Prima si toglie il fuoco: il campo in modifica salva sul blur, e un
    // input smontato da Esc non riceve `onBlur` — la bozza andrebbe persa.
    const attivo = document.activeElement;
    if (attivo instanceof HTMLElement && pannelloRef.current?.contains(attivo)) attivo.blur();
    dispatch({ type: "SET_SELECTED_TASK", payload: null });
  };
  useEffect(() => {
    const token = apriModale();
    const onKey = (e) => {
      if (e.key === "Escape" && inCima(token)) chiudiRef.current();
    };
    window.addEventListener("keydown", onKey);
    pannelloRef.current?.focus();
    return () => {
      chiudiModale(token);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  if (!task) return null;

  const currentAssignees = task.assignees || [];
  const availableMembers = editable
    ? getAssignableTeam().filter(m => !currentAssignees.includes(m.id))
    : [];

  // Categorie selezionabili = quelle disponibili al ruolo; includo sempre quella
  // corrente del task così resta visibile anche se fuori dallo scope dell'utente.
  const availableCats = io.categorieDisponibili();
  const catOptions = task.category && !availableCats[task.category]
    ? { [task.category]: categories[task.category] || { label: task.category, icon: "" }, ...availableCats }
    : availableCats;

  // `daCampo`: niente toast di successo (B-6) — la conferma è «Salvato ✓»
  // accanto al campo, accesa solo a esito noto e positivo. Un errore resta un
  // toast, e il campo non dice «Salvato».
  const updateField = async (field, value) => {
    const esito = await dispatch({ type: "UPDATE_TASK", payload: { id: task.id, [field]: value }, daCampo: true });
    if (!esito?.error) segna(field);
    return esito;
  };

  // Persiste un campo testo dalla bozza, solo se l'utente l'ha modificato e il
  // valore è diverso. `nullable` → stringa vuota diventa null (client/praticaRef).
  // Il titolo è obbligatorio: se svuotato si ripristina il valore corrente.
  const commitText = async (field, { nullable = false } = {}) => {
    // Un campo mai toccato non si scrive (A-2): la bozza potrebbe essere più
    // vecchia del task, e scriverla cancellerebbe la modifica di un collega.
    const versione = toccati.current.get(field);
    if (versione === undefined) return;
    const trimmed = (draft[field] || "").trim();
    if (field === "title" && !trimmed) {
      toccati.current.delete(field);
      setDraft(d => ({ ...d, title: task.title || "" }));
      impostaAvviso({ id: task.id, testo: "Il titolo è obbligatorio: è tornato quello precedente." });
      return;
    }
    const next = nullable ? (trimmed || null) : trimmed;
    const curr = task[field] ?? (nullable ? null : "");
    if (next === curr) { toccati.current.delete(field); return; }
    const esito = await updateField(field, next);
    if (!esito?.error && toccati.current.get(field) === versione) toccati.current.delete(field);
  };

  const pickClient = (c) => {
    const name = c.name;
    cli.close();
    // La scelta è già un salvataggio: il campo non è più «in modifica».
    toccati.current.delete("client");
    if (name !== (task.client ?? null)) updateField("client", name);
    // Eredita i contatti dall'anagrafica solo se il campo è ancora vuoto: non
    // sovrascrive un contatto già digitato a mano o già presente sul task.
    const contact = clientContact(c);
    const shouldFillContact = contact && !draft.contact.trim() && !task.contact;
    setDraft(d => ({ ...d, client: name, contact: shouldFillContact ? contact : d.contact }));
    if (shouldFillContact) {
      toccati.current.delete("contact");
      updateField("contact", contact);
    }
  };

  const handleStatusChange = (e) => updateField("status", e.target.value);

  const handleDelete = async () => {
    const ok = await conferma({
      title: "Spostare nel cestino?",
      body: `"${task.title}" resterà recuperabile dal Cestino.`,
      cta: "Sposta nel cestino", danger: true,
    });
    if (ok) dispatch({ type: "DELETE_TASK", payload: task.id });
  };

  const labelStyle = { fontSize: 11, fontWeight: 600, color: "var(--text-muted)", marginBottom: 6 };
  const fieldStyle = {
    width: "100%", border: "1px solid var(--border)", borderRadius: 8,
    padding: "6px 10px", fontSize: 13, fontFamily: "inherit", background: "var(--card)",
  };
  const chiudiPannello = () => chiudiRef.current();

  return (
    <>
      {/* Il velo chiude al click. Da tastiera la chiusura è Esc (sopra) e il
          bottone ✕: il velo resta comunque un controllo con nome, per chi
          naviga con uno screen reader. */}
      <div
        role="button" tabIndex={0}
        onClick={chiudiPannello} onKeyDown={attivaConTastiera(chiudiPannello)}
        aria-label="Chiudi pannello task"
        style={{ position: "fixed", inset: 0, background: "rgba(15,32,68,0.4)", zIndex: Z.slideOverBackdrop }} />
      <div
        ref={pannelloRef}
        role="dialog"
        aria-modal="true"
        aria-label={`Task: ${task.title || "senza titolo"}`}
        tabIndex={-1}
        className="slide-right vd-sheet-full" style={{
        outline: "none",
        position: "fixed", top: 0, right: 0, width: isMobile ? "100vw" : 480,
        background: "var(--card)", zIndex: Z.slideOver, boxShadow: "-20px 0 60px rgba(0,0,0,0.15)",
        // overflow:hidden sul guscio + scroll SOLO sul corpo (vedi sotto): su iOS
        // scrollare l'intero elemento fixed alto 100dvh lascia il fondo (box
        // commento) dietro la toolbar del browser e irraggiungibile. Header fisso,
        // corpo scrollabile = pattern già usato da ChatPanel.
        display: "flex", flexDirection: "column", overflow: "hidden",
      }}>
        {/* Header — pannello fixed a top:0: su iPhone il padding-top include
            l'inset della status bar, altrimenti chip e pulsante di chiusura
            finiscono sotto ora/batteria. */}
        <div style={rowStartBetween}>
          <div>
            <div style={rowGap8Mb8}>
              <CategoryChip category={task.category} />
              <PriorityBadge priority={task.priority} />
              {isOverdue(task) && <span style={boxF11Bold}>⚠️ Scaduto</span>}
            </div>
            {editable ? (
              <>
                <input
                  className="playfair"
                  value={draft.title}
                  onChange={e => scriviBozza("title", e.target.value)}
                  onBlur={() => commitText("title")}
                  onKeyDown={e => { if (e.key === "Enter") e.currentTarget.blur(); }}
                  placeholder="Titolo del task"
                  aria-label="Titolo del task"
                  style={boxF18Bold}
                  {...ariaCampo("vd-task-titolo-err", avvisoTitolo)}
                />
                <SalvatoInLinea visibile={salvato("title")} />
                <FieldError id="vd-task-titolo-err">{avvisoTitolo}</FieldError>
              </>
            ) : (
              <div className="playfair" style={txtF18Bold}>{task.title}</div>
            )}
          </div>
          <div style={stiliComuni.rowGap6}>
            <button onClick={handleDelete} title="Sposta nel cestino" aria-label="Sposta nel cestino" style={boxF13White}
              {...conTastiera(
                e => e.currentTarget.style.background = "rgba(220,38,38,0.4)",
                e => e.currentTarget.style.background = "var(--card)",
              )}
            ><Icona nome="cestino" dimensione={16} /></button>
            <button onClick={chiudiPannello} aria-label="Chiudi" title="Chiudi" style={stiliComuni.btnChiudiTestata}><Icona nome="chiudi" dimensione={16} /></button>
          </div>
        </div>

        <div style={colFlex1Gap20}>
          {/* I campi in una colonna più compatta (10 e non 20, come nel
              modale «Nuovo Task»): lo spazio va alla descrizione. Allegati,
              commenti e cronologia restano staccati di 20. */}
          <div style={stiliComuni.colGap10}>
            {/* Status + Scadenza */}
            <div style={stiliComuni.grid2ColGap12}>
              <div>
                <div style={labelStyle}>STATO<SalvatoInLinea visibile={salvato("status")} /></div>
                {editable ? (
                  <select value={task.status} onChange={handleStatusChange} style={{ ...fieldStyle, cursor: "pointer" }}>
                    {STATUSES.map(s => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
                  </select>
                ) : (
                  <div style={boxF13R8}>
                    {STATUS_LABELS[task.status] || task.status}
                  </div>
                )}
              </div>
              <div>
                <div style={{ ...labelStyle, color: isOverdue(task) ? "var(--danger)" : "var(--text-muted)" }}>
                  SCADENZA {isOverdue(task) && "⚠️"}
                  <SalvatoInLinea visibile={salvato("dueDate")} />
                </div>
                {editable ? (
                  <DateTimePicker
                    value={task.dueDate}
                    onChange={iso => updateField("dueDate", iso)}
                    hasError={isOverdue(task)}
                    ariaLabel="Scadenza"
                  />
                ) : (
                  <div style={{ fontSize: 13, padding: "4px 8px", background: "var(--surface2)", borderRadius: 8, display: "inline-block", color: isOverdue(task) ? "var(--danger)" : "var(--text)" }}>
                    {task.dueDate ? `${formatDate(task.dueDate)} ${formatTime(task.dueDate)}` : "—"}
                  </div>
                )}
              </div>
            </div>

            {/* Categoria + Priorità (modificabili) */}
            {editable && (
              <div style={stiliComuni.grid2ColGap12}>
                <div>
                  <div style={labelStyle}>CATEGORIA<SalvatoInLinea visibile={salvato("category")} /></div>
                  <select value={task.category || ""} onChange={e => updateField("category", e.target.value)} style={{ ...fieldStyle, cursor: "pointer" }}>
                    {Object.entries(catOptions).map(([k, v]) => <option key={k} value={k}>{v?.icon ? `${v.icon} ` : ""}{v?.label || k}</option>)}
                  </select>
                </div>
                <div>
                  <div style={labelStyle}>PRIORITÀ<SalvatoInLinea visibile={salvato("priority")} /></div>
                  <select value={task.priority || ""} onChange={e => updateField("priority", e.target.value)} style={{ ...fieldStyle, cursor: "pointer" }}>
                    {Object.entries(PRIORITIES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                  </select>
                </div>
              </div>
            )}

            {/* Meta */}
            <div style={stiliComuni.grid2ColGap12}>
              <TaskAssegnatari
                assegnati={currentAssignees}
                disponibili={availableMembers}
                editable={editable}
                getMember={getMember}
                onChange={(next) => updateField("assignees", next)}
                salvato={salvato("assignees")}
              />
              <div style={stiliComuni.relative}>
                <div style={labelStyle}>CLIENTE<SalvatoInLinea visibile={salvato("client")} /></div>
                {editable ? (
                  <>
                    <input
                      value={draft.client}
                      onChange={e => scriviBozza("client", e.target.value)}
                      {...cli.inputProps}
                      // L'onBlur del suggeritore va CHIAMATO, non sostituito:
                      // qui serve anche persistere il campo.
                      onBlur={() => { cli.inputProps.onBlur(); commitText("client", { nullable: true }); }}
                      placeholder={clients.length ? "Cerca o scrivi un nome…" : "Es. Famiglia Rossi…"}
                      style={fieldStyle}
                    />
                    <ClientSuggestions matches={cli.matches} visible={cli.visible} onPick={pickClient} />
                  </>
                ) : (
                  <div style={boxF13R8}>
                    {task.client || <span style={stiliComuni.txtMuted}>—</span>}
                  </div>
                )}
              </div>
            </div>

            {/* Pratica (n° libero) + Contatti */}
            <div style={stiliComuni.grid2ColGap12}>
              <div>
                <div style={labelStyle}>N° PRATICA<SalvatoInLinea visibile={salvato("praticaRef")} /></div>
                {editable ? (
                  <input
                    value={draft.praticaRef}
                    onChange={e => scriviBozza("praticaRef", e.target.value)}
                    onBlur={() => commitText("praticaRef", { nullable: true })}
                    placeholder="es. PR-2026-001"
                    style={fieldStyle}
                  />
                ) : (
                  <div style={boxF13R8}>
                    {task.praticaRef || <span style={stiliComuni.txtMuted}>—</span>}
                  </div>
                )}
              </div>
              <div>
                <div style={labelStyle}>CONTATTI<SalvatoInLinea visibile={salvato("contact")} /></div>
                {editable ? (
                  <input
                    value={draft.contact}
                    onChange={e => scriviBozza("contact", e.target.value)}
                    onBlur={() => commitText("contact", { nullable: true })}
                    placeholder="Telefono, email…"
                    style={fieldStyle}
                  />
                ) : (
                  <div style={boxF13R8}>
                    {task.contact
                      ? <ContactText text={task.contact} />
                      : <span style={stiliComuni.txtMuted}>—</span>}
                  </div>
                )}
              </div>
            </div>

            {/* Description */}
            <div>
              <div style={labelStyle}>DESCRIZIONE<SalvatoInLinea visibile={salvato("description")} /></div>
              {editable ? (
                <textarea
                  value={draft.description}
                  onChange={e => scriviBozza("description", e.target.value)}
                  onBlur={() => commitText("description")}
                  rows={6}
                  placeholder="Dettagli del task…"
                  style={{ ...fieldStyle, lineHeight: 1.6, resize: "vertical" }}
                />
              ) : (
                <div style={boxF13Text}>
                  {task.description || <span style={stiliComuni.txtMuted}>Nessuna descrizione.</span>}
                </div>
              )}
            </div>
          </div>

          {/* Attachments (Block 5 — allegati reali) */}
          <TaskAttachments taskId={task.id} editable={editable} />

          <TaskCommenti taskId={task.id} commenti={task.comments || []} />

          {/* Cronologia (sessione 42): chi ha creato + modifiche di stato, priorità,
              assegnatari, scadenza, cestino/ripristino. Sola lettura.
              Dal 17 agosto (A-3, passo 3) se la carica da sé per il solo task
              aperto, come già fa TaskAttachments qui sopra: non è più un campo
              dello stato globale riempito a ogni idratazione. */}
          <TaskHistoryPanel taskId={task.id} />
        </div>
      </div>
    </>
  );
});
