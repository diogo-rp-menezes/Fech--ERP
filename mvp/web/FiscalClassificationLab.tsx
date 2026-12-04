import { useEffect, useRef, useState, type FormEvent } from "react";
import type {
  ClassificationInput,
  ClassificationResult,
} from "../shared/fiscalClassification.js";
import type { Command, Envelope } from "../shared/commands.js";
import type { Product } from "../shared/views.js";
import { api, envelope } from "./api.js";
import { WorkspaceForm, useWindowEditState } from "./Workspace.js";

type LatestTrial = {
  productVersion: number;
  date: string;
  classification: Record<string, string>;
  issues: string[];
};

export function FiscalClassificationLab({ product }: { product: Product }) {
  const [latest, setLatest] = useState<LatestTrial | null>(null);
  const [review, setReview] = useState<{
    input: ClassificationInput;
    result: ClassificationResult;
  }>();
  const [stale, setStale] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [ncm, setNcm] = useState("");
  const [cest, setCest] = useState("");
  const [cClassTrib, setClassTrib] = useState("");
  const [trialId, setTrialId] = useState<string>();
  const [reviewNote, setReviewNote] = useState("");
  const [validUntil, setValidUntil] = useState("");
  const request = useRef<Envelope | null>(null);
  const supplierRequest = useRef<Envelope | null>(null);
  const trialEdited = useRef(false);
  const setWindowEdited = useWindowEditState();

  useEffect(() => {
    let current = true;
    api<LatestTrial | null>(
      `fiscal/classification/latest?productId=${product.id}`,
    )
      .then((trial) => {
        if (current) setLatest(trial);
      })
      .catch(() => {
        if (current) setError("Não foi possível consultar o último ensaio.");
      });
    return () => {
      current = false;
    };
  }, [product.id]);

  function invalidatePreview() {
    setStale(true);
    setMessage("");
    setTrialId(undefined);
    request.current = null;
    supplierRequest.current = null;
  }

  function markEdited() {
    trialEdited.current = true;
    setWindowEdited?.(true);
    invalidatePreview();
  }

  async function preview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const value = (name: string) => String(fields.get(name) ?? "").trim();
    const file = fields.get("xml");
    setBusy(true);
    setError("");
    setMessage("");
    setTrialId(undefined);
    setReviewNote("");
    setWindowEdited?.(trialEdited.current);
    supplierRequest.current = null;
    request.current = null;
    setStale(true);
    try {
      if (file instanceof File && file.size > 200_000)
        throw Error("Selecione um XML de até 200 KB.");
      const input: ClassificationInput = {
        productId: product.id,
        productVersion: product.version,
        date: value("date"),
        crt: value("crt") as ClassificationInput["crt"],
        gtin: value("gtin") || undefined,
        search: value("search") || undefined,
        xml: file instanceof File && file.size ? await file.text() : undefined,
        ncm: ncm.replaceAll(".", "").trim() || undefined,
        cest: cest || undefined,
        icmsTreatment: value(
          "icmsTreatment",
        ) as ClassificationInput["icmsTreatment"],
        rtcRegime: value("rtcRegime") as ClassificationInput["rtcRegime"],
        restaurantSupply: value(
          "restaurantSupply",
        ) as ClassificationInput["restaurantSupply"],
        cClassTrib: cClassTrib || undefined,
      };
      const result = await api<ClassificationResult>(
        "fiscal/classification/preview",
        input,
      );
      setReview({ input, result });
      setValidUntil(input.date);
      setStale(false);
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Não foi possível analisar a classificação.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (
      !review ||
      stale ||
      busy ||
      review.input.productVersion !== product.version
    )
      return;
    setBusy(true);
    setError("");
    request.current ??= envelope({
      type: "fiscal.classificationTrial",
      input: review.input,
      fingerprint: review.result.fingerprint,
    });
    try {
      const saved = await api<{ id: string }>("commands", request.current);
      setTrialId(saved.id);
      trialEdited.current = false;
      setWindowEdited?.(false);
      setMessage("Ensaio salvo no histórico do produto.");
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Não foi possível salvar o ensaio.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function updateSupplierReview(
    command: Extract<
      Command,
      {
        type: "fiscal.supplierReviewRecord" | "fiscal.supplierReviewEnd";
      }
    >,
  ) {
    if (busy || stale || review?.input.productVersion !== product.version)
      return;
    setBusy(true);
    setError("");
    supplierRequest.current ??= envelope(command);
    try {
      await api("commands", supplierRequest.current);
      invalidatePreview();
      setWindowEdited?.(trialEdited.current);
      setMessage(
        command.type === "fiscal.supplierReviewRecord"
          ? "Revisão de ensaio registrada. Analise novamente para conferir o reaproveitamento."
          : "Revisão encerrada. Analise novamente para conferir a situação.",
      );
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Não foi possível registrar a revisão.",
      );
    } finally {
      setBusy(false);
    }
  }

  const result = review?.result;
  const supplierReview = result?.supplierReview;
  return (
    <WorkspaceForm onSubmit={preview} onChange={markEdited}>
      <p>
        <strong>Simulação fiscal · NFC-e do DF</strong> · {product.code} ·{" "}
        {product.name}
      </p>
      <p className="muted">
        Teste classificações com dados fictícios. O ensaio é salvo separadamente
        da emissão e das vendas.
      </p>
      {latest && (
        <p className="muted">
          Último ensaio de {latest.date} · versão {latest.productVersion}
          {Object.entries(latest.classification).map(
            ([key, value]) => ` · ${key} ${value}`,
          )}
        </p>
      )}
      <div className="row">
        <label>
          Data de referência
          <input
            name="date"
            type="date"
            defaultValue="2026-11-08"
            required
            disabled={busy}
          />
        </label>
        <label>
          CRT simulado
          <select name="crt" disabled={busy}>
            <option value="1">1 · Simples Nacional</option>
            <option value="2">2 · Simples com excesso de sublimite</option>
            <option value="3">3 · Regime normal</option>
            <option value="4">4 · MEI</option>
          </select>
        </label>
      </div>
      <label>
        GTIN comercial da embalagem
        <input
          name="gtin"
          inputMode="numeric"
          maxLength={14}
          pattern="[0-9]{8}|[0-9]{12,14}"
          disabled={busy}
        />
      </label>
      <label>
        NF-e do fornecedor para cruzamento (opcional)
        <input
          name="xml"
          type="file"
          accept=".xml,text/xml,application/xml"
          disabled={busy}
        />
      </label>
      <label>
        Buscar NCM por descrição
        <input
          name="search"
          maxLength={100}
          placeholder={product.name}
          disabled={busy}
        />
      </label>
      <label>
        NCM para conferir (opcional)
        <input
          value={ncm}
          onChange={(event) => setNcm(event.target.value)}
          maxLength={10}
          pattern="[0-9]{8}|[0-9]{4}[.][0-9]{2}[.][0-9]{2}"
          inputMode="numeric"
          disabled={busy}
        />
      </label>
      {result?.ncmCandidates.length ? (
        <div className="stack">
          <strong>Candidatos NCM</strong>
          {result.ncmCandidates.map((item) => (
            <button
              className="secondary small"
              type="button"
              disabled={busy}
              key={item.code}
              onClick={() => {
                setNcm(item.code);
                setCest("");
                markEdited();
              }}
            >
              {item.code} · {item.description}
            </button>
          ))}
        </div>
      ) : null}
      <label>
        CEST para conferir (opcional)
        <select
          value={cest}
          onChange={(event) => setCest(event.target.value)}
          disabled={busy}
        >
          <option value="">Usar evidência disponível</option>
          {result?.cestCandidates.map((item) => (
            <option value={item.code} key={item.code}>
              {item.code} · {item.description}
            </option>
          ))}
        </select>
      </label>
      <label>
        Tratamento de ICMS informado para o ensaio
        <select name="icmsTreatment" disabled={busy}>
          <option value="unknown">A revisar</option>
          <option value="simplesWithoutCredit">
            Tributada no Simples sem permissão de crédito
          </option>
          <option value="previouslyCollected">
            ICMS já cobrado por ST ou antecipação
          </option>
        </select>
      </label>
      <label>
        Regime de IBS/CBS simulado
        <select name="rtcRegime" disabled={busy}>
          <option value="unknown">Aplicação a confirmar</option>
          <option value="regular">Regime regular no cenário simulado</option>
        </select>
      </label>
      <label>
        Tipo de fornecimento
        <select name="restaurantSupply" disabled={busy}>
          <option value="unknown">A revisar</option>
          <option value="preparedFood">
            Alimento preparado no estabelecimento
          </option>
          <option value="preparedNonAlcoholic">
            Bebida não alcoólica preparada no estabelecimento
          </option>
          <option value="resale">
            Item adquirido de terceiros e revendido
          </option>
          <option value="alcoholic">Bebida alcoólica</option>
          <option value="contractedFood">
            Alimentação contratada por pessoa jurídica
          </option>
        </select>
      </label>
      <label>
        cClassTrib para conferir (opcional)
        <select
          value={cClassTrib}
          onChange={(event) => setClassTrib(event.target.value)}
          disabled={busy}
        >
          <option value="">A revisar</option>
          {result?.rtcCandidates.map((item) => (
            <option value={item.code} key={item.code}>
              {item.code} · {item.description}
            </option>
          ))}
        </select>
      </label>
      {result && (
        <section aria-label="Resultado da simulação">
          <h3>Resultado da simulação</h3>
          {stale && <p>Os dados mudaram. Analise novamente para salvar.</p>}
          <p>
            {result.reference} · NCM {result.ncm ?? "a revisar"} · CEST{" "}
            {result.cest ?? "a revisar"} · CSOSN {result.csosn ?? "a revisar"} ·
            CST IBS/CBS {result.cstIbsCbs ?? "a revisar"}
          </p>
          {result.supplier && (
            <p>
              GTIN localizado na linha {result.supplier.line} do XML ·{" "}
              {result.supplier.description} · NCM {result.supplier.ncm} · CEST{" "}
              {result.supplier.cest ?? "ausente"}
            </p>
          )}
          <ul>
            {result.issues.map((issue) => (
              <li key={issue}>{issue}</li>
            ))}
          </ul>
          <button
            type="button"
            className="secondary"
            disabled={
              busy ||
              stale ||
              !!message ||
              review.input.productVersion !== product.version
            }
            onClick={() => void save()}
          >
            Salvar ensaio
          </button>
          {supplierReview && (
            <fieldset onChange={(event) => event.stopPropagation()}>
              <legend>Revisão do item do fornecedor</legend>
              <p>{supplierReview.message}</p>
              {supplierReview.active && (
                <p>
                  Referência {supplierReview.active.reference} · até{" "}
                  {supplierReview.active.validUntil}
                </p>
              )}
              {!stale &&
                (supplierReview.active ||
                  (supplierReview.canRecord && trialId)) && (
                  <>
                    {!supplierReview.active && (
                      <label>
                        Reutilizar no ensaio até
                        <input
                          type="date"
                          min={review.input.date}
                          value={validUntil}
                          disabled={busy}
                          onChange={(event) => {
                            setValidUntil(event.target.value);
                            supplierRequest.current = null;
                          }}
                        />
                      </label>
                    )}
                    <label>
                      {supplierReview.active
                        ? "Motivo do encerramento"
                        : "Referência da revisão contábil simulada"}
                      <input
                        value={reviewNote}
                        maxLength={500}
                        disabled={busy}
                        onChange={(event) => {
                          setReviewNote(event.target.value);
                          supplierRequest.current = null;
                        }}
                      />
                    </label>
                    {supplierReview.active ? (
                      <button
                        type="button"
                        className="secondary"
                        disabled={busy || reviewNote.trim().length < 5}
                        onClick={() =>
                          void updateSupplierReview({
                            type: "fiscal.supplierReviewEnd",
                            reviewId: supplierReview.active!.id,
                            reason: reviewNote.trim(),
                          })
                        }
                      >
                        Encerrar revisão
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="secondary"
                        disabled={
                          busy ||
                          reviewNote.trim().length < 5 ||
                          !validUntil ||
                          validUntil < review.input.date
                        }
                        onClick={() =>
                          void updateSupplierReview({
                            type: "fiscal.supplierReviewRecord",
                            trialId: trialId!,
                            validUntil,
                            reviewReference: reviewNote.trim(),
                          })
                        }
                      >
                        Registrar revisão de ensaio
                      </button>
                    )}
                  </>
                )}
            </fieldset>
          )}
        </section>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {message && <p role="status">{message}</p>}
      <button disabled={busy}>
        {busy ? "Processando…" : "Analisar classificação"}
      </button>
    </WorkspaceForm>
  );
}
