import { ScoreIndicator, AnimatedScoreIndicator } from "@/components/ScoreIndicator";
import { useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import { PrintCover } from "@/components/PrintCover";
import { ConsultationErrorCard } from "@/components/ConsultationErrorCard";
import { Eye, Search } from "lucide-react";
import {
  PercentageProgressIndicatorComponent,
} from "@/components";
import { ConsultasRealizadasSection } from "@/containers/SpcMaxiResultado/components/ConsultasRealizadasSection";
import { GovernancaSection, hasGovernancaData } from "@/containers/SpcMaxiResultado/components/GovernancaSection";
import { toArray } from "@/containers/SpcMaxiResultado/components/GrupoEconomicoBlock";
import { HeaderSection } from "@/containers/SpcMaxiResultado/components/HeaderSection";
import { HistoricoOperacoesScrSection, hasHistoricoScrData } from "@/containers/SpcMaxiResultado/components/HistoricoOperacoesScrSection";
import { InformacoesCadastraisSection } from "@/containers/SpcMaxiResultado/components/InformacoesCadastraisSection";
import { QuadroSocialSection, hasQuadroSocialData } from "@/containers/SpcMaxiResultado/components/QuadroSocialSection";
import { InformacoesPositivasSection } from "@/containers/SpcMaxiResultado/components/InformacoesPositivasSection";
import { QuickNavigationSection } from "@/containers/SpcMaxiResultado/components/QuickNavigationSection";
import { ReloadConfirmationDialog } from "@/containers/SpcMaxiResultado/components/ReloadConfirmationDialog";
import { ConsultarInsumoDialog } from "@/containers/SpcMaxiResultado/components/ConsultarInsumoDialog";
import { ConsultarDocumentoDialog, type DocumentoConsulta } from "@/containers/SpcMaxiResultado/components/ConsultarDocumentoDialog";
import { ExtraConsultationExpiredDialog } from "@/containers/SpcMaxiResultado/components/ExtraConsultationExpiredDialog";
import { ConsultarInsumosAdicionaisDialog } from "@/containers/SpcMaxiResultado/components/ConsultarInsumosAdicionaisDialog";
import { InsumosAdicionaisSection } from "@/containers/SpcMaxiResultado/components/InsumosAdicionaisSection";
import {
  CNPJ_INSUMO_GROUPS,
  CPF_INSUMO_GROUPS,
  type Insumo,
} from "@/constants/insumo-groups";
import { REPORT_SECTIONS } from "@/constants/report-sections";
import type { PrintSection } from "@/components/PrintSectionsDialog";
import { NovasSecoesBanner } from "@/containers/SpcMaxiResultado/components/NovasSecoesBanner";
import {
  getRenderedReportSectionIds,
  scrollToTopAndWait,
} from "@/containers/SpcMaxiResultado/scrollToReportSection";
import { NegativosConsolidadosSection } from "@/containers/SpcMaxiResultado/components/NegativosConsolidadosSection";
import { type AlertaItem, AlertasSection } from "@/containers/SpcMaxiResultado/components/AlertasSection";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useDisabledInsumos } from "@/hooks/useDisabledInsumos";
import { formatCNPJ } from "@/utils/formatCNPJ";
import { formatCPF } from "@/utils/formatCPF";
import { formatCurrency } from "@/utils/formatCurrency";
import { formatDate } from "@/utils/formatDate";
import { getCompanyAge } from "@/utils/getCompanyAge";
import { apiFetch } from "@/lib/auth";
import type { SpcResultProduct } from "@/constants/result-products";
import {
  ReportReadOnlyContext,
  useReportReadOnly,
} from "@/containers/SpcMaxiResultado/ReportReadOnlyContext";

const API_URL = import.meta.env.VITE_API_URL;

type SortKey =
  | "inclusao"
  | "vencimento"
  | "valor"
  | "credor"
  | "cidade"
  | "origem"
  | "motivo"
  | "banco"
  | "agencia"
  | "contaCorrente"
  | "cheques"
  | "fonte"
  | "data"
  | "cartorio";
type SortDir = "asc" | "desc";

function parseBRDate(s: string): number {
  if (!s || s === "–") return 0;
  const [d, m, y] = s.split("/");
  return new Date(`${y}-${m}-${d}`).getTime();
}

function parseBRValue(s: string): number {
  if (!s || s === "–") return -Infinity;
  return parseFloat(
    s.replace("R$", "").replace(/\./g, "").replace(",", ".").trim(),
  );
}

function filterNegativosByGroup(records: any[], group: string): any[] {
  return group === "TODOS"
    ? records
    : records.filter((r) => r.grupo === group);
}

function sortNegativos(
  records: any[],
  sortKey: SortKey | null,
  sortDir: SortDir,
): any[] {
  if (!sortKey) return records;

  return [...records].sort((a, b) => {
    let va: string | number = a[sortKey];
    let vb: string | number = b[sortKey];
    if (sortKey === "inclusao" || sortKey === "vencimento") {
      va = parseBRDate(String(a[sortKey] ?? ""));
      vb = parseBRDate(String(b[sortKey] ?? ""));
    } else if (sortKey === "valor") {
      va = parseBRValue(String(a[sortKey] ?? ""));
      vb = parseBRValue(String(b[sortKey] ?? ""));
    } else {
      va = String(a[sortKey] ?? "");
      vb = String(b[sortKey] ?? "");
    }
    if (va < vb) return sortDir === "asc" ? -1 : 1;
    if (va > vb) return sortDir === "asc" ? 1 : -1;
    return 0;
  });
}

function buildNegativosChartData(records: any[]) {
  const grouped: Record<string, { data: string; valor: number }> = {};
  records.forEach((item: any) => {
    const data = item.vencimento || item.inclusao || item.data;
    const valor = parseBRValue(String(item.valor ?? ""));
    if (!data || !parseBRDate(data) || !Number.isFinite(valor)) return;
    grouped[data] ??= { data, valor: 0 };
    grouped[data].valor += valor;
  });
  const rows = Object.values(grouped).sort(
    (a, b) => parseBRDate(a.data) - parseBRDate(b.data),
  );

  let acumulado = 0;

  return rows.map((item) => {
    acumulado += item.valor;

    return {
      ...item,
      acumulado,
    };
  });
}

function buildNegativosResumo(records: any[]) {
  const datas = records
    .map((item: any) => item.inclusao || item.data || item.vencimento)
    .filter((data: string) => Boolean(parseBRDate(data)))
    .sort((a: string, b: string) => parseBRDate(a) - parseBRDate(b));
  const valores = records
    .map((item: any) => parseBRValue(String(item.valor ?? "")))
    .filter(Number.isFinite);
  return {
    count: records.length,
    valor: valores.length ? formatCurrency(valores.reduce((total: number, value: number) => total + value, 0)) : "-",
    antiga: datas[0] ?? "-",
    recente: datas.at(-1) ?? "-",
  };
}

/** Values made only of placeholders and separators, like "- , - - -", carry no information. */
function hasContactContent(value: unknown): value is string {
  return typeof value === "string" && /[a-z0-9]/i.test(value);
}

function normalizeContactValues(values: unknown, fallback: string): string[] {
  if (!Array.isArray(values) || values.length === 0) {
    return [hasContactContent(fallback) ? fallback : "-"];
  }

  return values.map((value) => (hasContactContent(value) ? value : "-"));
}

export interface SpcMaxiRequest {
  document: string;
  typeDocument: "CPF" | "CNPJ";
  telefone?: string;
  insumos: string[];
  consultedAt?: string;
}

/** A consultation that already happened: rendered as-is, read-only, without calling the API. */
export interface ConsultationSnapshot {
  request: SpcMaxiRequest;
  /** The `spc` object of the consultation response. */
  spc: unknown;
}

function getSpcResultQueryKey(productKey: string, request?: SpcMaxiRequest) {
  return [
    productKey,
    request?.document,
    request?.typeDocument,
    request?.consultedAt,
  ];
}

function getConsultationContext() {
  const storedCompany = localStorage.getItem("credits-platform-selected-company");
  const company = storedCompany ? JSON.parse(storedCompany) : null;
  const accessToken = localStorage.getItem("credits-platform-auth-token");

  if (!accessToken || !company?.id) {
    throw new Error("Sessão ou empresa selecionada não encontrada.");
  }

  return {
    companyId: company.id,
    authorization: `Bearer ${accessToken}`,
  };
}

function formatConsultaDateTime(value?: string): string {
  if (!value) return "-";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";

  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  })
    .format(date)
    .replace(", ", " às ");
}

const EXTRA_CONSULTATION_WINDOW_MS = 5 * 60 * 1000;

function isExtraConsultationExpired(value?: string): boolean {
  if (!value) return false;

  const consultedAt = new Date(value).getTime();
  return (
    !Number.isNaN(consultedAt) &&
    Date.now() - consultedAt >= EXTRA_CONSULTATION_WINDOW_MS
  );
}

function ExtraInsumoButton({
  label,
  consultingLabel,
  disabled = false,
  blocked = false,
  onConsultar,
}: {
  label: string;
  consultingLabel?: string;
  disabled?: boolean;
  /** Looks disabled but stays clickable, so the click can explain why. */
  blocked?: boolean;
  onConsultar: () => void;
}) {
  const readOnly = useReportReadOnly();
  const isConsulting = consultingLabel === label;

  if (readOnly) {
    return (
      <span className="self-start rounded-md bg-gray-100 px-2 py-0.5 text-[10px] font-semibold text-gray-500">
        Não consultado
      </span>
    );
  }

  return (
    <button
      type="button"
      onClick={onConsultar}
      disabled={Boolean(consultingLabel) || disabled}
      aria-disabled={blocked || undefined}
      className={`flex items-center gap-2 self-start rounded-md px-2 py-0.5 text-[10px] font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-70 ${
        blocked ? "cursor-not-allowed opacity-70" : ""
      }`}
      style={{ backgroundColor: "#C7D2FE", color: "#243871" }}
    >
      {isConsulting ? (
        <span className="h-3 w-3 animate-spin rounded-full border-2 border-[#243871] border-t-transparent" />
      ) : (
        <Search size={11} style={{ color: "#243871" }} />
      )}
      {isConsulting ? "Consultando..." : "Consultar"}
    </button>
  );
}

interface SpcMaxiResultadoPageProps {
  product?: SpcResultProduct;
  /** Renders this stored consultation read-only instead of consulting the API. */
  snapshot?: ConsultationSnapshot;
}

/** Labels the result sections use to flag an extra insumo that came back without data. */
const EXTRA_INSUMO_LABELS: Record<string, string> = {
  "5122": "Renda Presumida",
  "5142": "Limite Sugerido",
  "5194": "Comprometimento",
  "5262": "Alerta de Identidade à Fraude",
  "5256": "Operações no SCR",
  "5227": "Pontualidade de Pagamento",
  "5224": "Comportamento de Gastos",
};

/** Report sections where each (non-score) insumo shows up, to point the user to them. */
const INSUMO_SECTION_IDS: Record<string, string[]> = {
  "5122": ["section-score-positivo"],
  "5142": ["section-score-positivo"],
  "5194": ["section-score-positivo"],
  "5178": ["section-score-positivo"],
  "5179": ["section-score-positivo"],
  "5185": ["section-score-positivo"],
  "5262": ["section-antifraude"],
  "5265": ["section-antifraude"],
  "5267": ["section-cadastrais"],
  "24": ["section-governanca"],
  "49": ["section-governanca"],
  "23": ["section-governanca"],
  "5186": ["section-quadro-social"],
  "5241": ["section-governanca"],
  "5224": ["section-cadastro-positivo", "section-informacoes-positivas"],
  "5227": ["section-cadastro-positivo", "section-informacoes-positivas"],
  "5256": ["section-operacoes-scr"],
  "5257": ["section-historico-scr", "section-antifraude"],
};

const INSUMOS_ADICIONAIS_ERROR_MESSAGE =
  "Não foi possível consultar os insumos selecionados. Tente novamente.";

/** Documents consulted from the report (grupo econômico, sócios, administradores) always go to SPC MAXI. */
const DOCUMENTO_CONSULTA_PRODUCT_NAME = "325 SPC MAXI";
const DOCUMENTO_CONSULTA_REQUEST_KEY = "325-spc-maxi-request";
const DOCUMENTO_CONSULTA_RESULT_PATH = "/credito-risco/325-spc-maxi/resultado";

export default function SpcMaxiResultadoPage(
  props: SpcMaxiResultadoPageProps = {},
) {
  const productKey = props.product?.slug ?? "325-spc-maxi";
  const queryClient = useQueryClient();
  const { data: requestData } = useQuery<SpcMaxiRequest | undefined>({
    queryKey: [`${productKey}-request`],
    queryFn: () =>
      queryClient.getQueryData<SpcMaxiRequest>([`${productKey}-request`]),
    staleTime: Infinity,
    gcTime: Infinity,
    enabled: !props.snapshot,
  });

  // A new consultation started from this page keeps the same route, so remount to reset its state.
  const consultedAt = props.snapshot?.request.consultedAt ?? requestData?.consultedAt;
  return (
    <ReportReadOnlyContext.Provider value={Boolean(props.snapshot)}>
      <SpcMaxiResultadoContent key={consultedAt ?? ""} {...props} />
    </ReportReadOnlyContext.Provider>
  );
}

function SpcMaxiResultadoContent({
  product,
  snapshot,
}: SpcMaxiResultadoPageProps) {
  const readOnly = Boolean(snapshot);
  const productKey = product?.slug ?? "325-spc-maxi";
  const productName = product?.name ?? "325 SPC MAXI";
  const endpoint = product?.endpoint ?? "/api/325-spc-maxi";
  const defaultInsumos = product?.defaultInsumos ?? [];
  const searchPath = `/credito-risco/${productKey}`;
  const queryClient = useQueryClient();

  const [, navigate] = useLocation();

  // Subscribes to the cache entry so it isn't garbage-collected (default gcTime)
  // while this page is mounted without any other active observer, which was
  // causing an unwanted redirect back to the query screen after a few minutes.
  const { data: cachedRequestData } = useQuery<SpcMaxiRequest | undefined>({
    queryKey: [`${productKey}-request`],
    queryFn: () =>
      queryClient.getQueryData<SpcMaxiRequest>([`${productKey}-request`]),
    staleTime: Infinity,
    gcTime: Infinity,
    enabled: !readOnly,
  });
  const requestData = snapshot?.request ?? cachedRequestData;
  const excludedInsumos = [
    ...(!product && requestData?.typeDocument === "CNPJ" ? ["5228"] : []),
    ...(product?.excludedInsumos ?? []),
    ...(requestData
      ? product?.excludedInsumosByDocType?.[requestData.typeDocument] ?? []
      : []),
  ];
  const canConsultInsumo = (id: string) =>
    !excludedInsumos.includes(id) && !defaultInsumos.includes(id);
  const getRequestedInsumos = (insumos: string[]) =>
    Array.from(new Set(insumos.filter(canConsultInsumo)));
  // Insumos desabilitados no manager para este produto: não são oferecidos como extra.
  // Os que já vieram na consulta continuam na tela.
  const disabledInsumos = useDisabledInsumos(
    productKey.split("-")[0],
    requestData?.typeDocument,
    { enabled: !readOnly },
  );
  const canBuyInsumo = (id: string) =>
    canConsultInsumo(id) && !disabledInsumos.has(id);

  const [extraConsultationExpired, setExtraConsultationExpired] = useState(() =>
    !readOnly && isExtraConsultationExpired(requestData?.consultedAt),
  );
  const [showExpiredDialog, setShowExpiredDialog] = useState(false);

  useEffect(() => {
    // A stored consultation offers no extra consultations, so there is no window to track.
    if (readOnly || !requestData?.consultedAt) {
      setExtraConsultationExpired(false);
      return;
    }

    const consultedAt = new Date(requestData.consultedAt).getTime();
    if (Number.isNaN(consultedAt)) {
      setExtraConsultationExpired(false);
      return;
    }

    const remainingTime =
      consultedAt + EXTRA_CONSULTATION_WINDOW_MS - Date.now();

    const expireExtraConsultation = () => {
      setExtraConsultationExpired(true);
      setPendingExtraInsumo(null);
      setPendingInsumosAdicionais(null);
    };

    if (remainingTime <= 0) {
      expireExtraConsultation();
      return;
    }

    const timeoutId = window.setTimeout(expireExtraConsultation, remainingTime);

    return () => window.clearTimeout(timeoutId);
  }, [readOnly, requestData?.consultedAt]);

  const {
    data: spcData,
    isLoading,
    isError,
    error,
  } = useQuery({
    // Keyed by the consultation, not by its insumos: extra insumos replace the data under
    // this same (observed) key. A new key would be dropped right away by the global
    // `gcTime: 0`, refetched, and show the loading screen.
    queryKey: getSpcResultQueryKey(productKey, requestData),

    queryFn: async () => {
      if (!requestData) {
        throw new Error("Parâmetros da consulta não encontrados.");
      }

      const response = await apiFetch(
        `${API_URL}${endpoint}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            companyId: getConsultationContext().companyId,
            document: requestData.document,
            typeDocument: requestData.typeDocument,
            telefone: product ? undefined : requestData.telefone,
            insumos: product
              ? getRequestedInsumos(requestData.insumos).map(Number)
              : getRequestedInsumos(requestData.insumos),
          }),
        },
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data?.message || `Erro ao realizar a consulta ${productName}.`,
        );
      }

      return data?.spc;
    },

    // A snapshot is never sent to the API: each consultation is billed.
    enabled: Boolean(requestData) && !readOnly,
    initialData: snapshot?.spc,
    retry: false,
    staleTime: Infinity,
  });

  const isKeyboardReloadRef = useRef(false);

  useEffect(() => {
    // Reloading the viewer only re-renders the same snapshot; no warning needed.
    if (readOnly) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      const isReloadShortcut =
        event.key === "F5" ||
        (event.ctrlKey && event.key.toLowerCase() === "r") ||
        (event.metaKey && event.key.toLowerCase() === "r");

      if (isReloadShortcut) {
        event.preventDefault();
        isKeyboardReloadRef.current = true;
        setShowRedirectModal(true);
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [navigate, readOnly]);

  const initialScoreInsumos = useRef(
    (requestData?.insumos ?? []).map(String),
  );
  const isInsumoRequested = (id: string) =>
    !excludedInsumos.includes(id) && (
      requestData?.insumos.some((value) => String(value) === id) ||
      defaultInsumos.includes(id)
    );
  const showFinancialBehavior = isInsumoRequested("5224") || isInsumoRequested("5227");
  const includedScoreInsumos = Array.from(new Set([
    ...initialScoreInsumos.current,
    ...defaultInsumos,
  ]));
  // Scores consulted after the first load, in the order they were added.
  const [addedScoreInsumos, setAddedScoreInsumos] = useState<string[]>([]);
  const scoreOrder = requestData?.typeDocument === "CNPJ"
    ? ["5229", "78", "77", "5247"]
    : ["5228", "78", "77"];
  // Added scores go after the initial ones, so the scores already on screen keep their place.
  const selectedScoreIds = [
    ...scoreOrder.filter((id) => includedScoreInsumos.includes(id)),
    ...addedScoreInsumos.filter((id) => !includedScoreInsumos.includes(id)),
  ].filter((id) => !excludedInsumos.includes(id));
  const selectedPrimaryScoreId = selectedScoreIds[0] ??
    (requestData?.typeDocument === "CNPJ" ? "5229" : "5228");
  const primaryScores: Record<string, { label: string; value: unknown; probability?: unknown; riskClass?: unknown }> = {
    "5228": { label: "Score + Positivo", value: spcData?.["score-cadastro-positivo"]?.["detalhe-score-cadastro-positivo"]?.score, probability: spcData?.["score-cadastro-positivo"]?.["detalhe-score-cadastro-positivo"]?.probabilidadeInadimplencia, riskClass: spcData?.["score-cadastro-positivo"]?.["detalhe-score-cadastro-positivo"]?.classe },
    "78": { label: "Score 12 meses", value: spcData?.["spc-score-12-meses"]?.["detalhe-spc-score-12-meses"]?.[0]?.score, probability: spcData?.["spc-score-12-meses"]?.["detalhe-spc-score-12-meses"]?.[0]?.probabilidade, riskClass: spcData?.["spc-score-12-meses"]?.["detalhe-spc-score-12-meses"]?.[0]?.classe },
    "77": { label: "Score 3 meses", value: spcData?.["spc-score-3-meses"]?.["detalhe-spc-score-3-meses"]?.score, probability: spcData?.["spc-score-3-meses"]?.["detalhe-spc-score-3-meses"]?.probabilidade, riskClass: spcData?.["spc-score-3-meses"]?.["detalhe-spc-score-3-meses"]?.classe },
    "5229": { label: "Score PJ", value: spcData?.["score-pj"]?.["detalhe-score-pj"]?.score, probability: spcData?.["score-pj"]?.["detalhe-score-pj"]?.probabilidade, riskClass: spcData?.["score-pj"]?.["detalhe-score-pj"]?.classe },
    "5247": { label: "Score PJ MEI", value: spcData?.["score-pj-mei"]?.["detalhe-score-pj-mei"]?.score, probability: spcData?.["score-pj-mei"]?.["detalhe-score-pj-mei"]?.probabilidade, riskClass: spcData?.["score-pj-mei"]?.["detalhe-score-pj-mei"]?.classe },
  };
  const primaryScore = primaryScores[selectedPrimaryScoreId];
  const primaryScoreValue = primaryScore.value == null || String(primaryScore.value).trim() === ""
    ? NaN
    : Number(primaryScore.value);
  const hasPositiveScore = Number.isFinite(primaryScoreValue);
  const [scoreRevealed, setScoreRevealed] = useState(() =>
    selectedScoreIds.length > 0,
  );
  const [animatedPositiveScore, setAnimatedPositiveScore] = useState(0);
  const positiveScoreTarget = Number.isFinite(primaryScoreValue)
    ? Math.min(Math.max(primaryScoreValue, 0), 1000)
    : 0;

  useEffect(() => {
    setAnimatedPositiveScore(0);
    if (!scoreRevealed) return;

    const start = performance.now();
    let frameId = 0;
    const animate = (now: number) => {
      const progress = Math.min(Math.max((now - start) / 900, 0), 1);
      const easedProgress = 1 - Math.pow(1 - progress, 3);
      setAnimatedPositiveScore(positiveScoreTarget * easedProgress);
      if (progress < 1) frameId = requestAnimationFrame(animate);
    };
    frameId = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frameId);
  }, [scoreRevealed, positiveScoreTarget]);

  const [activeGroup, setActiveGroup] = useState("SPC");
  const [expanded, setExpanded] = useState(false);
  const [expandedRowKey, setExpandedRowKey] = useState<string | null>(null);
  const [sortKey, setSortKey] = useState<SortKey | null>(null);
  const [sortDir, setSortDir] = useState<SortDir>("asc");
  const [consultasExpanded, setConsultasExpanded] = useState(false);
  const [showRedirectModal, setShowRedirectModal] = useState(false);
  const [pendingDocumentoConsulta, setPendingDocumentoConsulta] =
    useState<DocumentoConsulta | null>(null);
  const [pendingExtraInsumo, setPendingExtraInsumo] = useState<{
    label: string;
    insumoId: string;
  } | null>(null);
  const [consultingExtraInsumo, setConsultingExtraInsumo] = useState<{
    id: string;
    label: string;
  } | null>(null);
  const [extraInsumoErrorLabel, setExtraInsumoErrorLabel] = useState<
    string | null
  >(null);
  const [unavailableExtraInsumos, setUnavailableExtraInsumos] = useState<
    string[]
  >([]);
  const [pendingInsumosAdicionais, setPendingInsumosAdicionais] = useState<
    Insumo[] | null
  >(null);
  const [consultingInsumosAdicionais, setConsultingInsumosAdicionais] =
    useState(false);
  const [insumosAdicionaisError, setInsumosAdicionaisError] = useState<
    string | null
  >(null);
  const [novasSecoes, setNovasSecoes] = useState<{
    sections: PrintSection[];
    insumosCount: number;
  } | null>(null);
  // Set right before the new data renders; read after the commit to find what changed.
  const [pendingSectionReveal, setPendingSectionReveal] = useState<{
    previousSectionIds: string[];
    candidateSectionIds: string[];
    insumosCount: number;
  } | null>(null);

  useEffect(() => {
    if (!pendingSectionReveal) return;

    const { previousSectionIds, candidateSectionIds, insumosCount } =
      pendingSectionReveal;
    const renderedSectionIds = getRenderedReportSectionIds();
    const changedSectionIds = new Set([
      ...renderedSectionIds.filter((id) => !previousSectionIds.includes(id)),
      ...candidateSectionIds.filter((id) => renderedSectionIds.includes(id)),
    ]);
    const sections = REPORT_SECTIONS.filter(({ id }) =>
      changedSectionIds.has(id),
    );

    setPendingSectionReveal(null);
    setNovasSecoes({ sections, insumosCount });

    sections.forEach(({ id }) => {
      const element = document.getElementById(id);
      if (!element) return;

      // Re-adding the attribute after a reflow restarts the highlight animation.
      element.removeAttribute("data-new-section");
      void element.offsetWidth;
      element.setAttribute("data-new-section", "");

      const handleAnimationEnd = (event: AnimationEvent) => {
        if (event.target !== element) return;
        element.removeAttribute("data-new-section");
        element.removeEventListener("animationend", handleAnimationEnd);
      };
      element.addEventListener("animationend", handleAnimationEnd);
    });
  }, [pendingSectionReveal]);
  const extraInsumoErrorMessage = "Não há dados disponíveis.";
  const hasExtraInsumoInProgress = Boolean(
    pendingExtraInsumo ||
      consultingExtraInsumo ||
      pendingInsumosAdicionais ||
      consultingInsumosAdicionais,
  );
  const isConsultingScore = consultingExtraInsumo?.id === selectedPrimaryScoreId;

  useEffect(() => {
    setExpandedRowKey(null);
  }, [activeGroup, expanded, sortKey, sortDir]);

  const handleOpenReloadModal = () => {
    isKeyboardReloadRef.current = false;
    setShowRedirectModal(true);
  };

  const handleCancelReload = () => {
    isKeyboardReloadRef.current = false;
    setShowRedirectModal(false);
  };

  const handleConfirmReload = () => {
    isKeyboardReloadRef.current = false;
    setShowRedirectModal(false);
    navigate(searchPath);
  };

  const openExtraInsumoConfirmation = (item: {
    label: string;
    insumoId: string;
  }) => {
    if (extraConsultationExpired) {
      setShowExpiredDialog(true);
      return;
    }

    if (hasExtraInsumoInProgress || !canBuyInsumo(item.insumoId)) {
      return;
    }
    setPendingExtraInsumo(item);
  };

  const handleConfirmExtraInsumo = () => {
    if (!pendingExtraInsumo || extraConsultationExpired) return;

    const item = pendingExtraInsumo;
    setPendingExtraInsumo(null);
    void handleConsultarInsumoExtra(item);
  };

  const handleConfirmDocumentoConsulta = () => {
    if (!pendingDocumentoConsulta) return;

    const { documento, typeDocument } = pendingDocumentoConsulta;
    setPendingDocumentoConsulta(null);

    // Always SPC MAXI: it accepts CPF and CNPJ, while some products using this page are PJ only.
    queryClient.setQueryData<SpcMaxiRequest>([DOCUMENTO_CONSULTA_REQUEST_KEY], {
      document: documento.replace(/\D/g, ""),
      typeDocument,
      insumos: [],
      consultedAt: new Date().toISOString(),
    });

    window.scrollTo({ top: 0 });
    navigate(DOCUMENTO_CONSULTA_RESULT_PATH);
  };

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((current) => (current === "asc" ? "desc" : "asc"));
      return;
    }

    setSortKey(key);
    setSortDir("asc");
  };

  const ccfSource = (() => {
    const payload = spcData?.ccf;
    const detalhes = payload?.["detalhe-ccf"];

    if (Array.isArray(detalhes)) return detalhes;
    if (detalhes) return [detalhes];
    if (Array.isArray(payload)) return payload;
    if (Array.isArray(payload?.ccf)) return payload.ccf;
    if (Array.isArray(payload?.dados)) return payload.dados;

    return [];
  })();

  const ccfSourceRecords =
    ccfSource.map((item: any) => {
      const inclusao =
        item?.$?.["data-ultimo-cheque"] ??
        item?.["data-ultimo-cheque"] ??
        item?.["data-inclusao"] ??
        item?.["data-ocorrencia"] ??
        item?.data;
      const dataExibicao = inclusao
        ? inclusao.includes("/")
          ? inclusao
          : (() => {
              const [year, month, day] = String(inclusao)
                .split("T")[0]
                .split("-");
              return `${day}/${month}/${year}`;
            })()
        : "-";

      return {
        tipo: item?.$?.["tipo-ocorrencia"] ?? item?.tipo ?? "",
        inclusao: dataExibicao,
        vencimento: "–",
        valor: "–",
        contrato: item?.contrato ?? "",
        credor: item?.$?.origem,
        cidade: item?.cidade ? `${item.cidade}/${item.estado ?? ""}` : "-",
        origem: item?.origem,
        motivo: `${item?.motivo?.codigo} - ${item?.motivo?.descricao}`,
        banco:
          [
            item?.["ultimo-cheque"]?.banco?.codigo,
            item?.["ultimo-cheque"]?.banco?.nome,
          ]
            .filter(Boolean)
            .join(" - ") || "-",
        agencia: item?.["ultimo-cheque"]?.["numero-agencia"],
        contaCorrente: "-",
        cheques: "-",
        fonte: "CCF",
        grupo: "CCF",
      };
    }) ?? [];

  // Cheque contra-ordem (contumácia) records are shown in the CCF group too.
  const contumaciaSource = (() => {
    const payload = spcData?.contumacia ?? spcData?.cotumacia;
    const detalhes = payload?.["detalhe-contumacia"] ?? payload?.detalhe;

    if (Array.isArray(detalhes)) return detalhes;
    if (detalhes) return [detalhes];
    if (Array.isArray(payload)) return payload;

    return [];
  })();

  const contumaciaRecords = contumaciaSource.map((item: any) => {
    const dadosBancarios = item?.["cheque-inicial"]?.["dados-bancarios"];
    const inclusao = item?.["data-inclusao"] ?? item?.["data-ocorrencia"];
    const banco =
      [dadosBancarios?.banco?.codigo, dadosBancarios?.banco?.nome]
        .filter(Boolean)
        .join(" - ") || "-";
    const cidade =
      [item?.cidade, item?.estado].filter(Boolean).join(" / ") || "-";

    return {
      tipo: "",
      inclusao: inclusao
        ? String(inclusao).includes("/")
          ? inclusao
          : formatDate(inclusao)
        : "-",
      vencimento: "–",
      valor: "–",
      credor: banco,
      cidade,
      origem: item?.origem ?? "-",
      motivo: item?.motivo?.descricao ?? item?.motivo ?? "-",
      banco,
      agencia: dadosBancarios?.["numero-agencia"] ?? "-",
      contaCorrente: dadosBancarios?.["numero-conta-corrente"] ?? "-",
      cheques: `${item?.["cheque-inicial"]?.numero ?? "-"} / ${
        item?.["cheque-final"]?.numero ?? "-"
      }`,
      fonte: "CCF",
      grupo: "CCF",
    };
  });

  const ccfRecords = [...ccfSourceRecords, ...contumaciaRecords];

  const dadosAdicionaisContato =
    spcData?.["dados-adicionais-contato"] ??
    spcData?.["dados-adicionais-de-contato"];
  const detalhesContato =
    dadosAdicionaisContato?.["detalhe-dados-adicionais-de-contato"] ??
    dadosAdicionaisContato?.["detalhe-dados-adicionais-contato"];

  const body = Array.isArray(detalhesContato)
    ? detalhesContato
        .filter((row) => row && typeof row === "object" && !Array.isArray(row))
        .flatMap((row) => {
          const enderecos = normalizeContactValues(
            [row.enderecosPF, row.enderecosPJ].find(
              (values) => Array.isArray(values) && values.length > 0,
            ),
            row.endereco ?? row["endereco-completo"] ?? "-",
          );
          const emails = normalizeContactValues(row.emails, row.email ?? "-");
          const telefones = normalizeContactValues(
            row.telefones,
            row.telefone ?? "-",
          );
          const celulares = normalizeContactValues(
            row.celulares,
            row.celular ?? row["telefone-celular"] ?? "-",
          );
          const rowCount = Math.max(
            enderecos.length,
            emails.length,
            telefones.length,
            celulares.length,
          );

          return Array.from({ length: rowCount }, (_, index) => ({
            endereco: enderecos[index] ?? "-",
            email: emails[index] ?? "-",
            telefone: telefones[index] ?? "-",
            celular: celulares[index] ?? "-",
          }));
        })
        .filter((row) => Object.values(row).some(hasContactContent))
    : [];

     console.log("body", body)

  const situacao = String(
    (spcData?.consumidor?.cpf
      ? spcData?.consumidor?.["situacao-cpf"]?.description
      : spcData?.consumidor?.["situacao-cnpj"]?.description) ?? "",
  ).trim();

  const situacaoNormalizada = situacao.toUpperCase();
  const isPendenteRegularizacao = situacaoNormalizada === "PENDENTE DE REGULARIZACAO";
  const isRegular = ["REGULAR", "ATIVO", "ATIVA"].includes(situacaoNormalizada);

  const GROUPS = [
    {
      key: "SPC",
      label: "SPC",
      count: Number(spcData?.spc?.resumo?.["quantidade-total"] ?? 0),
      valor: formatCurrency(spcData?.spc?.resumo?.["valor-total"]),
      antiga:
        Number(spcData?.spc?.resumo?.["quantidade-total"] ?? 0) <= 1
          ? formatDate(spcData?.spc?.resumo?.["data-ultima-ocorrencia"])
          : formatDate(
              spcData?.spc?.["detalhe-spc"]?.reduce((oldest, current) =>
                new Date(current["data-inclusao"]) <
                new Date(oldest["data-inclusao"])
                  ? current
                  : oldest,
              )?.["data-inclusao"],
            ),
      recente: formatDate(spcData?.spc?.resumo?.["data-ultima-ocorrencia"]),
    },
    {
      key: "SERASA",
      label: "SERASA",
      count: Number(
        spcData?.["pendencia-financeira"]?.resumo?.["quantidade-total"] ?? 0,
      ),
      valor: formatCurrency(
        spcData?.["pendencia-financeira"]?.resumo?.["valor-total"],
      ),
      antiga: formatDate(
        spcData?.["pendencia-financeira"]?.["ocorrencia-mais-antiga-chequenet"],
      ),
      recente: formatDate(
        spcData?.["pendencia-financeira"]?.[
          "ocorrencia-mais-recente-chequenet"
        ],
      ),
    },
    {
      key: "PROTESTOS",
      label: "PROTESTOS",
      count: Number(spcData?.protesto?.resumo?.["quantidade-total"] ?? 0),
      valor: formatCurrency(spcData?.protesto?.resumo?.["valor-total"]),
      antiga: formatDate(
        spcData?.protesto?.resumo?.["data-primeira-ocorrencia"],
      ),
      recente: formatDate(
        spcData?.protesto?.resumo?.["data-ultima-ocorrencia"],
      ),
    },
    {
      key: "CCF",
      label: "CCF",
      count: ccfRecords.length,
      valor: "–",
      antiga: ccfRecords.length
        ? [...ccfRecords].sort(
            (a, b) => parseBRDate(a.inclusao) - parseBRDate(b.inclusao),
          )[0].inclusao
        : "-",
      recente: ccfRecords.length
        ? ([...ccfRecords]
            .sort((a, b) => parseBRDate(a.inclusao) - parseBRDate(b.inclusao))
            .at(-1)?.inclusao ?? "-")
        : "-",
    },
  ];

  const verifySpcDataCidade = (item: any) =>
    item["cidade-associado"] ? `${item["cidade-associado"]}/${item.estado}` : `${item["nome-entidade"]}` || `${"-"}`;

  const spcRecords =
    spcData?.spc?.["detalhe-spc"]?.map((item: any) => ({
      tipo: item["comprador-fiador-avalista"],
      inclusao: new Date(item["data-inclusao"]).toLocaleDateString("pt-BR"),
      vencimento: new Date(item["data-vencimento"]).toLocaleDateString("pt-BR"),
      valor: Number(item.valor).toLocaleString("pt-BR", {
        style: "currency",
        currency: "BRL",
      }),
      contrato: item.contrato,
      "comprador-fiador-avalista": item["comprador-fiador-avalista"],
      credor: item["nome-associado"],
      cidade: verifySpcDataCidade(item),
      origem: item["nome-entidade"],
      telefone: item["telefone-associado"],
      fonte: "SPC",
      grupo: "SPC",
    })) ?? [];

  const serasaRecords =
    spcData?.["pendencia-financeira"]?.["detalhe-pendencia-financeira"]?.map(
      (item: any) => ({
        tipo: Boolean(item.avalista) ? "AVALISTA" : "COMPRADOR",
        inclusao: new Date(item["data-ocorrencia"]).toLocaleDateString("pt-BR"),
        vencimento: new Date(item["data-ocorrencia"]).toLocaleDateString(
          "pt-BR",
        ),
        valor: Number(item["valor-pendencia"]).toLocaleString("pt-BR", {
          style: "currency",
          currency: "BRL",
        }),
        contrato: item.contrato,
        credor: item.origem,
        cidade: item.cidade && item.estado ? `${item.cidade}/${item.estado}` : `${"-"}`,
        origem: item["titulo-ocorrencia"],
        fonte: "SERASA",
        grupo: "SERASA",
      }),
    ) ?? [];

  const protestoRecords =
    spcData?.protesto?.["detalhe-protesto"]?.map((item: any) => ({
      tipo: "",
      inclusao: new Date(item["data-protesto"]).toLocaleDateString("pt-BR"),
      vencimento: new Date(item["data-protesto"]).toLocaleDateString("pt-BR"),
      origem: "Protesto",
      data: new Date(item["data-protesto"]).toLocaleDateString("pt-BR"),
      cartorio: item.cartorio,
      cidade: `${item.cidade}/${item.estado}`,
      valor: Number(item.valor).toLocaleString("pt-BR", {
        style: "currency",
        currency: "BRL",
      }),
      fonte: "PROTESTOS",
      grupo: "PROTESTOS",
    })) ?? [];

  const ALL_RECORDS = [
    ...spcRecords,
    ...serasaRecords,
    ...protestoRecords,
    ...ccfRecords,
  ];

  const base = filterNegativosByGroup(ALL_RECORDS, activeGroup);
  const chartData = buildNegativosChartData(base);

  const activeGroupData = GROUPS.find((g) => g.key === activeGroup);
  const shouldShowChart =
    (activeGroupData?.count ?? 0) > 0 && chartData.length >= 2;

  const filtered = sortNegativos(base, sortKey, sortDir);

  const PAGE = 5;
  const visible = expanded ? filtered : filtered.slice(0, PAGE);
  const remaining = filtered.length - PAGE;

  // The print shows every group stacked, with all of its records.
  const negativosPrintGroups = GROUPS.map((group) => {
    const records = filterNegativosByGroup(ALL_RECORDS, group.key);
    const groupChartData = buildNegativosChartData(records);

    return {
      key: group.key,
      label: group.label,
      resumo: buildNegativosResumo(records),
      records: sortNegativos(records, sortKey, sortDir),
      chartData: groupChartData,
      shouldShowChart: group.count > 0 && groupChartData.length >= 2,
    };
  });

  const normalize = (value?: string) =>
    (value ?? "")
      .toUpperCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/\bRUA\b/g, "R")
      .replace(/\(.*?\)/g, "")
      .replace(/\s+/g, " ")
      .trim();

  const enderecoAtual = spcData?.consumidor?.endereco;

  const ultimoEndereco =
    spcData?.["ultimo-endereco-informado"]?.[
      "detalhe-ultimo-endereco-informado"
    ]?.[0];

  const enderecoDiferente =
    !!enderecoAtual &&
    !!ultimoEndereco &&
    (normalize(enderecoAtual.logradouro) !==
      normalize(ultimoEndereco.logradouro) ||
      normalize(enderecoAtual.cep) !== normalize(ultimoEndereco.cep));

  const consultas =
    spcData?.["consulta-realizada"]?.["detalhe-consulta-realizada"] ?? [];

  const hasHistoricoScr = hasHistoricoScrData(spcData);

  const hoje = new Date();
  const umMesAtras = new Date();
  umMesAtras.setDate(hoje.getDate() - 30);

  const consultasUltimos30Dias = consultas.filter((consulta) => {
    const dataConsulta = new Date(consulta["data-consulta"]);
    return dataConsulta >= umMesAtras && dataConsulta <= hoje;
  });

  const possuiAltoVolumeConsultas = consultasUltimos30Dias.length > 10;
  const alertaDocumento =
    spcData?.["alerta-documento"]?.["detalhe-alerta-documento"]?.[0];
  const participacaoMercadoCapitais =
    spcData?.["insumo-participacao-mercado-capitais"]?.[
      "detalhe-insumo-participacao-mercado-capitais"
    ];
  const participaMercadoCapitaisRaw =
    participacaoMercadoCapitais?.["participante-mercado-capital"];
  const participaMercadoCapitais =
    participaMercadoCapitaisRaw === true ||
    String(participaMercadoCapitaisRaw).toLowerCase() === "true";

  const identidadeFraudeRaw = (spcData?.["alerta-identidade-fraude"] ?? spcData?.["alertta-identidade-fraude"])?.["detalhe-alerta-identidade-fraude"];
  const identidadeFraudeDetalhes = Array.isArray(identidadeFraudeRaw)
    ? identidadeFraudeRaw
    : identidadeFraudeRaw ? [identidadeFraudeRaw] : [];
  const alertasIdentidade: AlertaItem[] = isInsumoRequested("5262")
    ? identidadeFraudeDetalhes.flatMap((item: any): AlertaItem[] => {
        const indicador = String(item?.["alerta-fraude"] ?? "").toLowerCase();
        if (indicador !== "true" && indicador !== "false") return [];
        const ativo = indicador === "true";
        return [{
          titulo: "Alerta de Identidade à Fraude",
          severidade: ativo ? "alto" : "baixo",
          descricao: ativo
            ? "Foi identificado um alerta de identidade na consulta."
            : "Nenhum alerta de identidade identificado na consulta.",
          fonte: "SPC Brasil",
          tipo: "Antifraude",
        }];
      })
    : [];

  const alertasHistoricoScr: AlertaItem[] = isInsumoRequested("5257") ?
   !hasHistoricoScr
      ? [
          {
            titulo: "Alerta de Histórico SCR",
            severidade: "medio",
            descricao: "Nenhuma informação disponível para este documento.",
            fonte: "SPC Brasil",
            tipo: "Histórico SCR",
          }
        ]
      : []
    : [];

  // SPC wraps the message as "S===Texto da Mensagem===S"; strip the markers and normalize to sentence case.
  const mensagemComplementoRaw = spcData?.["mensagem-complemento"];
  const mensagemComplemento =
    typeof mensagemComplementoRaw === "string"
      ? mensagemComplementoRaw.replace(/^\s*S===|===S\s*$/g, "").trim().toLowerCase()
      : "";
  const mensagemComplementoFormatada =
    mensagemComplemento.charAt(0).toUpperCase() + mensagemComplemento.slice(1);

  const alertaLiminar: AlertaItem[] =
  mensagemComplementoFormatada ? [
    {
      titulo: "Mensagem Complementar",
      severidade: "padrao",
      descricao: mensagemComplementoFormatada,
      fonte: "SPC Brasil",
      tipo: "Mensagem Complementar",
    }
  ] : [];


  const alertas: Array<AlertaItem & { data?: string }> = [
    ...alertasIdentidade,
    ...(isInsumoRequested("5262") && !alertasIdentidade.length ? [{
      titulo: "Alerta de Identidade à Fraude",
      severidade: "medio" as const,
      descricao: "Não há dados disponíveis para este insumo.",
      fonte: "SPC Brasil",
      tipo: "Antifraude",
    }] : []),
    ...(participacaoMercadoCapitais
      ? [
          {
            severidade: participaMercadoCapitais ? "medio" as const : "baixo" as const,
            titulo: "Participação no Mercado de Capitais",
            descricao: participaMercadoCapitais
              ? "Há participação registrada no mercado de capitais."
              : "Não há participação registrada no mercado de capitais.",
            fonte: "SPC Brasil",
            tipo: "Mercado de Capitais",
          },
        ]
      : []),
    ...(enderecoDiferente
      ? [
          {
            severidade: "baixo" as const,
            titulo: "Endereço desatualizado",
            descricao:
              "O endereço informado difere do último endereço registrado nas bases consultadas.",
            fonte: "SPC Brasil",
            tipo: "Endereço",
          },
        ]
      : []),
    ...(alertaDocumento
      ? [
          {
            severidade: "alto" as const,
            titulo: "Alerta de documento",
            descricao: "Foi identificado um alerta de documento na consulta.",
            fonte: alertaDocumento?.["entidade-origem"] ?? "SPC Brasil",
            tipo: alertaDocumento?.["tipo-documento-alerta"] ?? "Documento",
            detalhes: [
              {
                label: "Data Inclusão",
                value: formatDate(alertaDocumento?.["data-inclusao"]),
              },
              {
                label: "Data Ocorrência",
                value: formatDate(alertaDocumento?.["data-ocorrencia"]),
              },
              {
                label: "Motivo",
                value: alertaDocumento?.motivo ?? "-",
              },
            ],
          },
        ]
      : []),
    ...(possuiAltoVolumeConsultas
      ? [
          {
            severidade: "alto" as const,
            titulo: "Alto volume de consultas recentes",
            descricao: `${consultasUltimos30Dias.length} consultas nos últimos 30 dias — possível busca intensiva por crédito.`,
            data: consultasUltimos30Dias.sort(
              (a, b) =>
                new Date(b["data-consulta"]).getTime() -
                new Date(a["data-consulta"]).getTime(),
            )[0]["data-consulta"],
            fonte: "SPC Brasil",
            tipo: spcData?.consumidor?.cpf ? "CPF" : "CNPJ",
          },
        ]
      : []),
      ...alertasHistoricoScr,
      ...alertaLiminar,
  ];

  const resumoTabela = buildNegativosResumo(base);

  useEffect(() => {
    if (!requestData) {
      navigate(searchPath);
    }
  }, [navigate, requestData]);

  if (!requestData) {
    return null;
  }

  const isPessoaFisica = Boolean(spcData?.consumidor?.cpf);
  const idade = isPessoaFisica
    ? String(spcData?.consumidor?.idade ?? "").trim()
    : getCompanyAge(spcData?.consumidor?.["data-fundacao"]);
  const idadeText = idade !== "" && idade !== "-" ? `${idade} anos` : "";
  const sexoText = isPessoaFisica
    ? String(spcData?.consumidor?.sexo ?? "").trim()
    : "";
  const localizacaoText = [
    spcData?.consumidor?.endereco?.cidade,
    spcData?.consumidor?.endereco?.estado,
  ]
    .map((value) => String(value ?? "").trim())
    .filter(Boolean)
    .join("/");
  const metadataText = [idadeText, sexoText, localizacaoText]
    .filter(Boolean)
    .join(" · ");

  const scoreCadastroPositivoRaw = spcData?.["score-cadastro-positivo"]?.["detalhe-score-cadastro-positivo"]?.score;
  const scoreCadastroPositivo = scoreCadastroPositivoRaw == null || String(scoreCadastroPositivoRaw).trim() === ""
    ? NaN
    : Number(scoreCadastroPositivoRaw);
  const score12MesesRaw =
    spcData?.["spc-score-12-meses"]?.["detalhe-spc-score-12-meses"]?.[0]?.score;
  const score12Meses = score12MesesRaw == null || String(score12MesesRaw).trim() === ""
    ? NaN
    : Number(score12MesesRaw);
  const score3Meses = Number(
    spcData?.["spc-score-3-meses"]?.["detalhe-spc-score-3-meses"]?.score,
  );
  const scorePj = Number(spcData?.["score-pj"]?.["detalhe-score-pj"]?.score);
  const scorePjMei = Number(
    spcData?.["score-pj-mei"]?.["detalhe-score-pj-mei"]?.score,
  );
  const scoreCandidates = [
    {
      source: "cadastro",
      label: "Score + Positivo",
      score: scoreCadastroPositivo,
      probability: primaryScores["5228"].probability,
      riskClass: primaryScores["5228"].riskClass,
      insumoId: "5228",
      message:
        "Avalia o risco de crédito a partir do histórico de pagamentos e do comportamento financeiro do consumidor.\nCombina informações positivas e históricas para gerar uma análise mais completa do perfil de crédito.\nApoia decisões de concessão de crédito de forma mais segura e assertiva.",
    },
    {
      source: "12-meses",
      label: "Score 12 meses",
      score: score12Meses,
      probability: primaryScores["78"].probability,
      riskClass: primaryScores["78"].riskClass,
      insumoId: "78",
      message:
        spcData?.["spc-score-12-meses"]?.["detalhe-spc-score-12-meses"]?.[0]?.[
          "mesagem-interpretativa-score"
        ] ?? "",
    },
    {
      source: "3-meses",
      label: "Score 3 meses",
      score: score3Meses,
      probability: primaryScores["77"].probability,
      riskClass: primaryScores["77"].riskClass,
      insumoId: "77",
      message:
        spcData?.["spc-score-3-meses"]?.["detalhe-spc-score-3-meses"]?.[
          "mesagem-interpretativa-score"
        ] ?? "",
    },
    {
      source: "pj",
      label: "Score PJ",
      score: scorePj,
      probability: primaryScores["5229"].probability,
      riskClass: primaryScores["5229"].riskClass,
      insumoId: "5229",
      message:
        spcData?.["score-pj"]?.["detalhe-score-pj"]?.[
          "mesagem-interpretativa-score"
        ] ?? "",
    },
    {
      source: "pj-mei",
      label: "Score PJ MEI",
      score: scorePjMei,
      probability: primaryScores["5247"].probability,
      riskClass: primaryScores["5247"].riskClass,
      insumoId: "5247",
      message:
        spcData?.["score-pj-mei"]?.["detalhe-score-pj-mei"]?.[
          "mesagem-interpretativa-score"
        ] ?? "",
    },
  ].filter((candidate) =>
    !excludedInsumos.includes(candidate.insumoId) &&
    (candidate.source !== "cadastro" || scoreRevealed || defaultInsumos.includes(candidate.insumoId)),
  );

  const remainingScoreCandidates = selectedScoreIds.slice(1).flatMap((id) =>
    scoreCandidates.filter((candidate) => candidate.insumoId === id),
  );
  const scoreGridClassName = requestData?.typeDocument === "CNPJ" && remainingScoreCandidates.length >= 3
    ? "md:grid-cols-3"
    : remainingScoreCandidates.length > 1
      ? "md:grid-cols-2"
      : "grid-cols-1";

  const getScoreColor = (value: number) => {
    if (value >= 675) return "#259f58";
    if (value >= 467) return "#ffca39";
    return "#f6a020";
  };


  const rendaPresumidaValue = isPessoaFisica
    ? spcData?.["renda-presumida-spc"]?.resumo?.["valor-total"]
    : (spcData?.["faturamento-presumido"]?.["detalhe-faturamento-presumido"]?.[
        "valor-faturamento"
      ] ?? spcData?.["faturamento-presumido"]?.resumo?.["valor-total"]);

  const limiteSugeridoValue = isPessoaFisica
    ? spcData?.["limite-credito-sugerido"]?.resumo?.["valor-total"]
    : spcData?.["limite-credito-pj"]?.["detalhe-limite-credito-pj"]?.[
        "valor-limite-credito"
      ];

  const gastoEstimadoPjDetalhes =
    spcData?.["insumo-gasto-estimado-pj-atualizado"]?.[
      "detalhe-insumo-gasto-estimado-pj-atualizado"
    ];
  const gastoEstimadoPjAtualizadoValor = toArray<any>(
    gastoEstimadoPjDetalhes,
  ).find((detalhe) => detalhe?.valor != null)?.valor;

  const gastoEstimadoPjValue = isPessoaFisica
    ? null
    : (gastoEstimadoPjAtualizadoValor ??
      spcData?.["gasto-estimado-pj"]?.["detalhe-gasto-estimado-pj"]?.[
        "valor"
      ] ??
      spcData?.["gasto-estimado-pj"]?.resumo?.["valor-total"]);

  const quantidadeFuncionariosValue = isPessoaFisica
    ? null
    : spcData?.["quantidade-funcionario"]?.["detalhe-quantidade-funcionario"]?.["qtdeFuncionario"];

  // Shown in Dados Cadastrais only when the insumo was requested; empty means it came without data.
  const quantidadeFuncionarios = isInsumoRequested("5267")
    ? quantidadeFuncionariosValue != null
      ? Number(quantidadeFuncionariosValue).toLocaleString("pt-BR")
      : ""
    : undefined;

  const limiteSugeridoIndisponivel = Boolean(
    spcData?.["limite-credito-sugerido"] &&
    Array.isArray(
      spcData?.["limite-credito-sugerido"]?.["detalhe-limite-credito-sugerido"],
    ) &&
    spcData?.["limite-credito-sugerido"]?.resumo?.["quantidade-total"] &&
    !spcData?.["limite-credito-sugerido"]?.resumo?.["valor-total"] &&
    !spcData?.["limite-credito-sugerido"]?.[
      "detalhe-limite-credito-sugerido"
    ]?.some(
      (item: any) =>
        item?.["valor-limite-credito"] !== undefined ||
        item?.valor !== undefined,
    ),
  );

  const hasUsableExtraInsumoResponse = (
    label: string,
    nextSpcData: Record<string, any>,
  ) => {
    switch (label) {
      case "Renda Presumida":
        return Boolean(
          nextSpcData?.["renda-presumida-spc"]?.resumo?.["valor-total"] ||
          nextSpcData?.["renda-presumida-spc"]?.[
            "detalhe-renda-presumida-spc"
          ]?.some(
            (item: any) =>
              item?.["valor-renda"] !== undefined || item?.valor !== undefined,
          ),
        );
      case "Limite Sugerido":
        return Boolean(
          nextSpcData?.["limite-credito-sugerido"]?.resumo?.["valor-total"] ||
          nextSpcData?.["limite-credito-sugerido"]?.[
            "detalhe-limite-credito-sugerido"
          ]?.some(
            (item: any) =>
              item?.["valor-limite-credito"] !== undefined ||
              item?.valor !== undefined,
          ),
        );
      case "Comprometimento":
        return Boolean(
          nextSpcData?.["comprometimento-renda-mensal-pf"]?.[
            "detalhe-comprometimento-renda-mensal-pf"
          ]?.faixa ||
          nextSpcData?.["comprometimento-renda-mensal-pf"]?.resumo?.[
            "valor-total"
          ],
        );
      case "Alerta de Identidade à Fraude":
        return Boolean(
          (nextSpcData?.["alerta-identidade-fraude"] ?? nextSpcData?.["alertta-identidade-fraude"])?.[
            "detalhe-alerta-identidade-fraude"
          ]?.some(
            (item: any) =>
              item?.["alerta-fraude"] !== undefined ||
              item?.["tipo-alerta"] !== undefined ||
              item?.descricao !== undefined,
          ),
        );
      case "Operações no SCR":
        return Boolean(
          nextSpcData?.["insumo-operacao-scr"]?.["detalhe-insumo-operacao-scr"],
        );
      case "Pontualidade de Pagamento":
        return Boolean(
          nextSpcData?.["indice-pontualidade-pagamento-cadastro-positivo"]?.[
            "detalhe-indice-pontualidade-pagamento-cadastro-positivo"
          ],
        );
      case "Comportamento de Gastos":
        return Boolean(
          nextSpcData?.["indice-comportamento-gastos-cadastro-positivo"]?.[
            "detalhe-indice-comportamento-gastos-cadastro-positivo"
          ],
        );
      default:
        return true;
    }
  };

  /**
   * Swaps the result in place: same query key (consultedAt is kept), so the page only
   * re-renders with the new data, with no refetch, loading screen or remount.
   * Nothing is invalidated, since that would send the whole (paid) consultation again.
   */
  const applyExtraConsultationResult = (
    nextInsumos: string[],
    nextSpcData: unknown,
  ) => {
    queryClient.setQueryData(
      getSpcResultQueryKey(productKey, requestData),
      nextSpcData,
    );
    queryClient.setQueryData<SpcMaxiRequest>([`${productKey}-request`], {
      ...requestData,
      insumos: nextInsumos,
    });
  };

  const handleConsultarInsumoExtra = async (item: {
    label: string;
    insumoId?: string;
  }) => {
    if (!requestData || extraConsultationExpired) return;

    const insumoId =
      item.insumoId ??
      {
        "Renda Presumida": "5122",
        "Limite Sugerido": "5142",
        Comprometimento: "5194",
        "Alerta de Identidade à Fraude": "5262",
      }[item.label];

    if (!insumoId || !canBuyInsumo(insumoId)) return;

    const nextInsumos = getRequestedInsumos([...requestData.insumos, insumoId]);

    setConsultingExtraInsumo({ id: insumoId, label: item.label });
    setExtraInsumoErrorLabel(null);
    setUnavailableExtraInsumos((prev) =>
      prev.includes(item.label)
        ? prev
        : prev.filter((label) => label !== item.label),
    );

    try {
      const response = await apiFetch(
        `${API_URL}${endpoint}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            companyId: getConsultationContext().companyId,
            document: requestData.document,
            typeDocument: requestData.typeDocument,
            telefone: product ? undefined : requestData.telefone,
            insumos: product ? nextInsumos.map(Number) : nextInsumos,
          }),
        },
      );

      const payload = await response.json();

      if (!response.ok) {
        throw new Error(extraInsumoErrorMessage);
      }

      const nextSpcData = payload?.spc ?? payload;
      const hasUsableData =
        nextSpcData &&
        typeof nextSpcData === "object" &&
        hasUsableExtraInsumoResponse(item.label, nextSpcData);

      if (!hasUsableData) {
        setUnavailableExtraInsumos((prev) =>
          prev.includes(item.label) ? prev : [...prev, item.label],
        );
        throw new Error(extraInsumoErrorMessage);
      }

      setUnavailableExtraInsumos((prev) =>
        prev.filter((label) => label !== item.label),
      );

      if (scoreOrder.includes(insumoId)) {
        setAddedScoreInsumos((prev) =>
          prev.includes(insumoId) ? prev : [...prev, insumoId],
        );
      }

      applyExtraConsultationResult(nextInsumos, nextSpcData);
    } catch (error) {
      setUnavailableExtraInsumos((prev) =>
        prev.includes(item.label) ? prev : [...prev, item.label],
      );
      setExtraInsumoErrorLabel(item.label);
    } finally {
      setConsultingExtraInsumo(null);

      if (insumoId === selectedPrimaryScoreId) setScoreRevealed(true);
    }
  };

  // Same groups the query screen offers for this product and document type.
  const insumosAdicionaisGroups = (
    requestData.typeDocument === "CPF" ? CPF_INSUMO_GROUPS : CNPJ_INSUMO_GROUPS
  )
    .map((group) => ({
      ...group,
      items: group.items.filter(
        (item) =>
          !excludedInsumos.includes(item.id) &&
          (!disabledInsumos.has(item.id) || isInsumoRequested(item.id)),
      ),
    }))
    .filter((group) => group.items.length > 0);

  const consultedInsumoIds = new Set(
    insumosAdicionaisGroups
      .flatMap((group) => group.items.map((item) => item.id))
      .filter(isInsumoRequested),
  );

  const openInsumosAdicionaisConfirmation = (insumoIds: string[]) => {
    if (extraConsultationExpired) {
      setShowExpiredDialog(true);
      return;
    }

    if (hasExtraInsumoInProgress) return;

    const insumos = insumosAdicionaisGroups
      .flatMap((group) => group.items)
      .filter(
        (item, index, items) =>
          insumoIds.includes(item.id) &&
          canBuyInsumo(item.id) &&
          !consultedInsumoIds.has(item.id) &&
          items.findIndex(({ id }) => id === item.id) === index,
      );

    if (insumos.length > 0) setPendingInsumosAdicionais(insumos);
  };

  const handleConfirmInsumosAdicionais = () => {
    if (!pendingInsumosAdicionais || extraConsultationExpired) return;

    const insumoIds = pendingInsumosAdicionais.map((item) => item.id);
    setPendingInsumosAdicionais(null);
    void handleConsultarInsumosAdicionais(insumoIds);
  };

  // Re-sends the consultation with the new insumos and swaps the cached result in place:
  // the page re-renders with the new data, without a reload or a remount.
  const handleConsultarInsumosAdicionais = async (insumoIds: string[]) => {
    if (!requestData || extraConsultationExpired) return;

    const nextInsumos = getRequestedInsumos([
      ...requestData.insumos,
      ...insumoIds,
    ]);

    setConsultingInsumosAdicionais(true);
    setInsumosAdicionaisError(null);

    try {
      const response = await apiFetch(`${API_URL}${endpoint}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          companyId: getConsultationContext().companyId,
          document: requestData.document,
          typeDocument: requestData.typeDocument,
          telefone: product ? undefined : requestData.telefone,
          insumos: product ? nextInsumos.map(Number) : nextInsumos,
        }),
      });

      const payload = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(payload?.message || INSUMOS_ADICIONAIS_ERROR_MESSAGE);
      }

      const nextSpcData = payload?.spc ?? payload;

      if (!nextSpcData || typeof nextSpcData !== "object") {
        throw new Error(INSUMOS_ADICIONAIS_ERROR_MESSAGE);
      }

      const consultedLabels = insumoIds
        .map((id) => EXTRA_INSUMO_LABELS[id])
        .filter(Boolean);
      const unavailableLabels = consultedLabels.filter(
        (label) => !hasUsableExtraInsumoResponse(label, nextSpcData),
      );
      const newScoreIds = scoreOrder.filter((id) => insumoIds.includes(id));
      // With scores already on screen the main one stays, so new scores go to "Outros Scores".
      const scoreSectionIds = selectedScoreIds.length > 0
        ? ["section-additional-scores"]
        : ["section-score-positivo", "section-additional-scores"];
      const candidateSectionIds = insumoIds.flatMap((id) =>
        scoreOrder.includes(id) ? scoreSectionIds : INSUMO_SECTION_IDS[id] ?? [],
      );
      const previousSectionIds = getRenderedReportSectionIds();

      // Takes the user to the top first; the new data only renders once they get there.
      setNovasSecoes(null);
      await scrollToTopAndWait();

      setUnavailableExtraInsumos((prev) => [
        ...prev.filter((label) => !consultedLabels.includes(label)),
        ...unavailableLabels,
      ]);

      if (newScoreIds.length > 0) {
        setAddedScoreInsumos((prev) => [
          ...prev,
          ...newScoreIds.filter((id) => !prev.includes(id)),
        ]);
        setScoreRevealed(true);
      }

      applyExtraConsultationResult(nextInsumos, nextSpcData);
      setPendingSectionReveal({
        previousSectionIds,
        candidateSectionIds,
        insumosCount: insumoIds.length,
      });
    } catch (error) {
      setInsumosAdicionaisError(
        error instanceof Error && error.message
          ? error.message
          : INSUMOS_ADICIONAIS_ERROR_MESSAGE,
      );
    } finally {
      setConsultingInsumosAdicionais(false);
    }
  };

  const resumoFinanceiroItens = [
    {
      label: isPessoaFisica ? "Renda Presumida" : "Faturamento Presumido",
      insumoId: isPessoaFisica ? "5122" : "5178",
      value: rendaPresumidaValue ? formatCurrency(rendaPresumidaValue) : "",
    },
    {
      label: isPessoaFisica ? "Limite Sugerido" : "Limite de Crédito PJ",
      insumoId: isPessoaFisica ? "5142" : "5179",
      value: limiteSugeridoValue ? formatCurrency(limiteSugeridoValue) : "",
    },
    ...(isPessoaFisica
      ? [
          {
            label: "Comprometimento",
            insumoId: "5194",
            value:
              spcData?.["comprometimento-renda-mensal-pf"]?.[
                "detalhe-comprometimento-renda-mensal-pf"
              ]?.faixa ?? "",
          },
          {
            label: "Alerta de Identidade à Fraude",
            insumoId: "5262",
            value:
              (spcData?.["alerta-identidade-fraude"] ?? spcData?.["alertta-identidade-fraude"])?.[
                "detalhe-alerta-identidade-fraude"
              ]?.[0]?.["alerta-fraude"] === "true" ? (
                <span
                  className="inline-flex w-fit rounded-full px-2 py-0.5 text-xs font-semibold"
                  style={{
                    backgroundColor: "#FEE2E2",
                    color: "#DC2626",
                  }}
                >
                  Alerta ativo
                </span>
              ) : (spcData?.["alerta-identidade-fraude"] ?? spcData?.["alertta-identidade-fraude"])?.[
                  "detalhe-alerta-identidade-fraude"
                ]?.[0]?.["alerta-fraude"] === "false" ? (
                <span
                  className="inline-flex w-fit rounded-full px-2 py-0.5 text-xs font-semibold"
                  style={{
                    backgroundColor: "#DCFCE7",
                    color: "#15803D",
                  }}
                >
                  Sem alertas
                </span>
              ) : (
                ""
              ),
          },
        ]
      : [
          {
            label: "Gasto Estimado PJ",
            insumoId: "5185",
            value: gastoEstimadoPjValue
              ? formatCurrency(gastoEstimadoPjValue)
              : "",
          },
        ]),
  ].filter((item) => !excludedInsumos.includes(item.insumoId));

  const capitalSocial = spcData?.["capital-social"];
  const hasCapitalSocial =
    capitalSocial != null &&
    !(typeof capitalSocial === "string" && capitalSocial.trim() === "");

  // Capital Social leads the PJ indicators, followed by the financial summary ones.
  const scoreIndicatorItems = [
    ...(!isPessoaFisica && hasCapitalSocial
      ? [
          {
            label: "Capital Social",
            insumoId: "capital-social",
            value: formatCurrency(capitalSocial),
          },
        ]
      : []),
    ...resumoFinanceiroItens.filter((item) =>
      ["5122", "5178", "5142", "5179", "5194", "5185"].includes(item.insumoId),
    ),
  ];

  const paymentCapacityItems = resumoFinanceiroItens.filter((item) =>
    item.insumoId !== "5262",
  );

  const pontualidadePagamentoPercent = (() => {
    const segmentos =
      spcData?.["indice-pontualidade-pagamento-cadastro-positivo"]?.[
        "detalhe-indice-pontualidade-pagamento-cadastro-positivo"
      ]?.segmentos ?? [];

    const valores = segmentos.flatMap((segmento: any) =>
      (segmento?.periodos ?? [])
        .filter(
          (periodo: any) =>
            periodo?.descricao === "PAGAMENTO_EM_DIA" &&
            Number(periodo?.porcentual ?? 0) > 0,
        )
        .map((periodo: any) => Number(periodo?.porcentual ?? 0)),
    );

    if (!valores.length) return 0;

    const ordenados = [...valores].sort((a, b) => a - b);
    const meio = Math.floor(ordenados.length / 2);

    if (ordenados.length % 2 === 0) {
      return (ordenados[meio - 1] + ordenados[meio]) / 2;
    }

    return ordenados[meio];
  })();

  const hasPontualidadeData =
    spcData?.["indice-pontualidade-pagamento-cadastro-positivo"];

  const comprometimentoGastos = (() => {
    const segmentos =
      spcData?.["indice-comportamento-gastos-cadastro-positivo"]?.[
        "detalhe-indice-comportamento-gastos-cadastro-positivo"
      ]?.segmentos ?? [];

    const maiorSegmento = [...segmentos]
      .filter(
        (segmento: any) =>
          Number(segmento?.["porcentual-representatividade"] ?? 0) > 0,
      )
      .sort(
        (a: any, b: any) =>
          Number(b?.["porcentual-representatividade"] ?? 0) -
          Number(a?.["porcentual-representatividade"] ?? 0),
      )[0];

    return {
      percentual: Number(maiorSegmento?.["porcentual-representatividade"] ?? 0),
      nome: maiorSegmento?.nome ?? "-",
    };
  })();

  const hasComprometimentoData =
    spcData?.["indice-comportamento-gastos-cadastro-positivo"];

  const scrOperacao = (() => {
    const dados = spcData?.["insumo-operacao-scr"] ?? {};
    const detalhes = dados?.["detalhe-insumo-operacao-scr"] ?? [];
    const primeiro = (Array.isArray(detalhes) ? detalhes[0] : detalhes) ?? {};

    return {
      quantidade: primeiro?.quantidade ?? "0",
      resumoQuantidadeTotal: primeiro?.quantidade ?? "0",
      "data-inicio-relacionamento":
        primeiro?.["data-inicio-relacionamento"] ?? null,
      "valor-total-contratado-inicial": Number(
        primeiro?.["valor-total-contratado-inicial"] ?? 0,
      ),
      "valor-total-contratado-final": Number(
        primeiro?.["valor-total-contratado-final"] ?? 0,
      ),
      "quantidade-instituicao-scr":
        primeiro?.["quantidade-instituicao-scr"] ?? null,
    };
  })();

  

  const hasScrData = spcData?.["insumo-operacao-scr"];
  const hasComportamentoFinanceiroData =
    Boolean(hasPontualidadeData) ||
    Boolean(hasComprometimentoData) ||
    Boolean(hasScrData) ||
    hasHistoricoScr;

  console.log("spcData", spcData);
  console.log("spcData?.consumidor", spcData?.consumidor);

  if (isLoading) {
    return (
      <div className="flex min-h-[500px] items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-gray-200 border-t-[#243871]" />

          <div className="text-center">
            <p className="text-sm font-semibold text-gray-700">
              Consultando {productName}
            </p>

            <p className="mt-1 text-xs text-gray-400">
              Aguarde enquanto buscamos as informações.
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (isError) {
    return (
      <ConsultationErrorCard
        message={
          error instanceof Error
            ? error.message
            : "Não há dados disponíveis."
        }
        onBack={() => navigate(searchPath)}
      />
    );
  }

  return (
    <>
      {!readOnly && (
      <>
      <ReloadConfirmationDialog
        open={showRedirectModal}
        onOpenChange={setShowRedirectModal}
        onCancel={handleCancelReload}
        onConfirm={handleConfirmReload}
      />

      <ConsultarInsumoDialog
        open={Boolean(pendingExtraInsumo)}
        label={pendingExtraInsumo?.label}
        disabled={extraConsultationExpired}
        onOpenChange={(open) => {
          if (!open) setPendingExtraInsumo(null);
        }}
        onCancel={() => setPendingExtraInsumo(null)}
        onConfirm={handleConfirmExtraInsumo}
      />

      <ConsultarDocumentoDialog
        open={Boolean(pendingDocumentoConsulta)}
        productName={DOCUMENTO_CONSULTA_PRODUCT_NAME}
        consulta={pendingDocumentoConsulta}
        onOpenChange={(open) => {
          if (!open) setPendingDocumentoConsulta(null);
        }}
        onCancel={() => setPendingDocumentoConsulta(null)}
        onConfirm={handleConfirmDocumentoConsulta}
      />

      <ConsultarInsumosAdicionaisDialog
        open={Boolean(pendingInsumosAdicionais)}
        insumos={pendingInsumosAdicionais ?? []}
        disabled={extraConsultationExpired}
        onOpenChange={(open) => {
          if (!open) setPendingInsumosAdicionais(null);
        }}
        onCancel={() => setPendingInsumosAdicionais(null)}
        onConfirm={handleConfirmInsumosAdicionais}
      />

      <ExtraConsultationExpiredDialog
        open={showExpiredDialog}
        onOpenChange={setShowExpiredDialog}
        windowMs={EXTRA_CONSULTATION_WINDOW_MS}
        onNewConsultation={() => navigate(searchPath)}
      />
      </>
      )}

      <div className="w-full" data-print-document>
        <PrintCover />

        <HeaderSection
          productName={productName}
          protocol={spcData?.protocolo?.numero ?? ""}
          dateTime={formatConsultaDateTime(requestData.consultedAt)}
          operator={spcData.operador?.nome ?? ""}
          documentLabel={
            spcData?.consumidor?.cpf
              ? `CPF: ${formatCPF(spcData?.consumidor?.cpf)}`
              : `CNPJ: ${formatCNPJ(spcData?.consumidor?.cnpj)}`
          }
          documentCopyValue={
            spcData?.consumidor?.cpf ?? spcData?.consumidor?.cnpj
          }
          consumerName={
            spcData?.consumidor?.cpf
              ? spcData?.consumidor?.nome
              : spcData?.consumidor?.["razao-social"]
          }
          consumerNameCopyValue={
            spcData?.consumidor?.nome ?? spcData?.consumidor?.["razao-social"]
          }
          documentTypeLabel={spcData?.consumidor?.cpf ? "CPF" : "CNPJ"}
          situacao={situacao}
          isRegular={isRegular}
          isPendenteRegularizacao={isPendenteRegularizacao}
          metadataText={metadataText}
          onReload={readOnly ? undefined : handleOpenReloadModal}
          onNewQuery={readOnly ? undefined : () => navigate(searchPath)}
        />

        {novasSecoes && (
          <NovasSecoesBanner
            sections={novasSecoes.sections}
            insumosCount={novasSecoes.insumosCount}
            onClose={() => setNovasSecoes(null)}
          />
        )}


        <div id="section-score-positivo" className="bg-white rounded-xl border border-gray-200 p-5 mb-4">
          <div className="mb-4">
            <h2 className="text-sm font-semibold" style={{ color: "#243871" }}>{primaryScore.label}</h2>
          </div>

          <div className="grid grid-cols-[2fr_3fr_5fr] items-center gap-8">
            <div className="relative isolate col-span-2">
              {!scoreRevealed && readOnly && !hasPositiveScore && (
                <div className="absolute inset-0 z-10 flex items-center justify-center">
                  <span className="rounded-md bg-slate-50 px-3 py-2 text-xs font-semibold text-gray-600">
                    Score não consultado
                  </span>
                </div>
              )}
              {!scoreRevealed && !(readOnly && !hasPositiveScore) && (
                <div className="absolute inset-0 z-10 flex items-center justify-center">
                  <button
                    type="button"
                    onClick={() => {
                      // A score already in the response is only revealed; otherwise it is an extra consultation.
                      if (hasPositiveScore) {
                        setScoreRevealed(true);
                      } else {
                        openExtraInsumoConfirmation({ label: primaryScore.label, insumoId: selectedPrimaryScoreId });
                      }
                    }}
                    disabled={!hasPositiveScore && (
                      !canBuyInsumo(selectedPrimaryScoreId) || hasExtraInsumoInProgress
                    )}
                    aria-disabled={(!hasPositiveScore && extraConsultationExpired) || undefined}
                    className={`inline-flex items-center gap-2 rounded-md bg-[#243871] px-4 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#1b2b58] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#243871] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-70 ${
                      !hasPositiveScore && extraConsultationExpired ? "cursor-not-allowed opacity-70" : ""
                    }`}
                  >
                    {isConsultingScore ? (
                      <span
                        aria-hidden="true"
                        className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent"
                      />
                    ) : (
                      <Eye size={14} aria-hidden="true" />
                    )}
                    {isConsultingScore ? "Consultando..." : "Ver Score"}
                  </button>
                </div>
              )}
              {scoreRevealed && !hasPositiveScore && (
                <div className="absolute inset-0 z-10 flex items-center justify-center">
                  <span className="rounded-md bg-slate-50 px-3 py-2 text-xs font-semibold text-gray-600">
                    Não há dados disponíveis
                  </span>
                </div>
              )}
                <div
                  className={`relative z-0 ${scoreRevealed && hasPositiveScore ? "" : "pointer-events-none select-none blur-[10px]"}`}
                  aria-hidden={!scoreRevealed || !hasPositiveScore}
                >
                  <ScoreIndicator score={primaryScoreValue} animatedScore={animatedPositiveScore} probability={primaryScore.probability} riskClass={primaryScore.riskClass} isPositiveScore={selectedPrimaryScoreId === "5228"} isTwelveMonthPf={isPessoaFisica && selectedPrimaryScoreId === "78"} isPjScore={selectedPrimaryScoreId === "5229" || (!isPessoaFisica && selectedPrimaryScoreId === "78")} />

                </div>
            </div>
            {/* Financial indicators */}
            <div className="grid grid-cols-2 gap-1">
              {scoreIndicatorItems.map((item, index) => {
                const hasValue = item.value !== "" && item.value != null;
                const wasRequested = requestData.insumos.includes(item.insumoId) ||
                  defaultInsumos.includes(item.insumoId);
                const isUnavailable = unavailableExtraInsumos.includes(item.label) ||
                  (item.label === "Limite Sugerido" && limiteSugeridoIndisponivel) ||
                  (!hasValue && wasRequested);
                // A lone item on the last row takes the full width.
                const isLastOddItem =
                  index === scoreIndicatorItems.length - 1 &&
                  scoreIndicatorItems.length % 2 === 1;
                const title = item.label === "Limite Sugerido"
                  ? "Limite de Crédito Sugerido"
                  : item.label === "Comprometimento"
                    ? "Comprometimento de Renda"
                    : item.label;

                return (
                  <div
                    key={item.insumoId}
                    className={`${isLastOddItem ? "col-span-2 " : ""}rounded-lg border border-gray-100 bg-gray-50 p-3`}
                  >
                    <h3 className="text-xs font-semibold text-gray-700">{title}</h3>
                    {isUnavailable ? (
                      <p className="mt-2 text-xs font-medium text-gray-500">Não há dados disponíveis</p>
                    ) : hasValue ? (
                      <p className="mt-2 text-lg font-bold text-gray-600">{item.value}</p>
                    ) : (
                      <div className="relative isolate mt-2 min-h-7">
                        <p aria-hidden="true" className="relative z-0 pointer-events-none select-none text-lg font-bold text-gray-600 blur-[4px]">
                          {item.label === "Comprometimento" ? "00%" : "R$ 0.000,00"}
                        </p>
                        <div className="absolute inset-0 z-10 flex items-center justify-end">
                          <ExtraInsumoButton
                            label={item.label}
                            consultingLabel={consultingExtraInsumo?.label}
                            disabled={hasExtraInsumoInProgress || !canBuyInsumo(item.insumoId)}
                            blocked={extraConsultationExpired}
                            onConsultar={() => openExtraInsumoConfirmation({ label: item.label, insumoId: item.insumoId })}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {remainingScoreCandidates.length > 0 && (
          <div id="section-additional-scores" className="bg-white rounded-xl border border-gray-200 p-5 mb-4 mt-2">
            <div className={`grid items-center gap-6 ${scoreGridClassName}`}>
              {remainingScoreCandidates.map((scoreItem) => {
                if (!Number.isFinite(scoreItem.score)) {
                  return (
                    <div key={scoreItem.source} className="rounded-xl bg-slate-50 p-3">
                      <p className="text-sm font-semibold text-gray-700">{scoreItem.label}</p>
                      <p className="mt-2 text-xs text-gray-500">Não há dados disponíveis</p>
                    </div>
                  );
                }
                const value = Math.min(Math.max(scoreItem.score, 0), 1000);
                return (
                  <div key={scoreItem.source} className="min-w-0">
                    <h3 className="mb-4 text-sm font-semibold text-[#243871]">{scoreItem.label}</h3>
                    <AnimatedScoreIndicator score={value} probability={scoreItem.probability} riskClass={scoreItem.riskClass} isPositiveScore={scoreItem.insumoId === "5228"} isTwelveMonthPf={isPessoaFisica && scoreItem.insumoId === "78"} isPjScore={scoreItem.insumoId === "5229" || (!isPessoaFisica && scoreItem.insumoId === "78")} />
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <InformacoesCadastraisSection
          spcData={spcData}
          body={body}
          quantidadeFuncionarios={quantidadeFuncionarios}
        />

        <QuadroSocialSection
          spcData={spcData}
          isInsumoRequested={isInsumoRequested}
          onConsultarDocumento={readOnly ? undefined : setPendingDocumentoConsulta}
        />

        <GovernancaSection
          spcData={spcData}
          isInsumoRequested={isInsumoRequested}
          onConsultarDocumento={readOnly ? undefined : setPendingDocumentoConsulta}
        />

        <NegativosConsolidadosSection
          groups={GROUPS}
          activeGroup={activeGroup}
          setActiveGroup={setActiveGroup}
          expanded={expanded}
          setExpanded={setExpanded}
          resumoTabela={resumoTabela}
          visible={visible}
          remaining={remaining}
          shouldShowChart={shouldShowChart}
          chartData={chartData}
          handleSort={handleSort}
          sortKey={sortKey}
          sortDir={sortDir}
          expandedRowKey={expandedRowKey}
          setExpandedRowKey={setExpandedRowKey}
          printGroups={negativosPrintGroups}
          spcData={spcData}
        />

        <ConsultasRealizadasSection
          spcData={spcData}
          consultasExpanded={consultasExpanded}
          setConsultasExpanded={setConsultasExpanded}
        />

        <AlertasSection sectionId="section-antifraude" alertas={alertas} />

        {showFinancialBehavior && (
        <div
          id="section-cadastro-positivo"
          className="bg-white rounded-xl border border-gray-200 p-5 mb-4 mt-2"
        >
          <h2 className="text-sm font-semibold text-gray-700 mb-4">
            Comportamento Financeiro
          </h2>

          <div className="flex items-stretch gap-4">
            <div className="flex h-full w-full flex-col justify-center self-stretch">
              {hasPontualidadeData &&
              !unavailableExtraInsumos.includes("Pontualidade de Pagamento") ? (
                <>
                  <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-gray-500">
                    Pontualidade de Pagamento
                  </p>

                  <PercentageProgressIndicatorComponent
                    title="Pontualidade de Pagamento"
                    percentage={pontualidadePagamentoPercent}
                    barColor="#7EC8E3"
                    className="flex w-full flex-col justify-between rounded-lg bg-[#F8F9FB] shadow-none"
                  />
                </>
              ) : defaultInsumos.includes("5227") ||
                unavailableExtraInsumos.includes(
                  "Pontualidade de Pagamento",
                ) ? (
                <span className="inline-flex min-h-[65px] items-center rounded-lg bg-[#F8F9FB] px-3 text-[10px] font-semibold uppercase tracking-[0.08em] text-red-700">
                  Não há dados disponíveis
                </span>
              ) : (
                <>
                  <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-gray-500">
                    Pontualidade de Pagamento
                  </p>

                  <div className="w-full">
                    <div className="flex items-center justify-center w-[20%] rounded-xl bg-slate-50 p-3">
                      <ExtraInsumoButton
                        label="Pontualidade de Pagamento"
                        consultingLabel={consultingExtraInsumo?.label}
                        disabled={hasExtraInsumoInProgress}
                        blocked={extraConsultationExpired}
                        onConsultar={() =>
                          openExtraInsumoConfirmation({
                            label: "Pontualidade de Pagamento",
                            insumoId: "5227",
                          })
                        }
                      />
                    </div>
                  </div>
                </>
              )}
            </div>

            <div className="flex h-full w-full flex-col justify-center self-stretch">
              {hasComprometimentoData &&
              !unavailableExtraInsumos.includes("Comportamento de Gastos") ? (
                <>
                  <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-gray-500">
                    {spcData?.consumidor?.cpf
                      ? "Comprometimento de Gastos"
                      : "Comportamento de Gastos"}
                  </p>

                  <PercentageProgressIndicatorComponent
                    title={
                      spcData?.consumidor?.cpf
                        ? "Comprometimento de Gastos"
                        : "Comportamento de Gastos"
                    }
                    percentage={comprometimentoGastos.percentual}
                    barColor="#5B8DB8"
                    className="flex w-full flex-col justify-between rounded-lg bg-[#F8F9FB] shadow-none"
                    footer={
                      <span className="text-[8px] text-gray-500">
                        Maior concentração:{" "}
                        <strong className="text-[8px] text-gray-700">
                          {comprometimentoGastos.nome}
                        </strong>
                      </span>
                    }
                  />
                </>
              ) : defaultInsumos.includes("5224") ||
                unavailableExtraInsumos.includes(
                  "Comportamento de Gastos",
                ) ? (
                <span className="inline-flex min-h-[65px] items-center rounded-lg bg-[#F8F9FB] px-3 text-[10px] font-semibold uppercase tracking-[0.08em] text-red-700">
                  Não há dados disponíveis
                </span>
              ) : (
                <>
                  <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-gray-500">
                    {spcData?.consumidor?.cpf
                      ? "Comprometimento de Gastos"
                      : "Comportamento de Gastos"}
                  </p>

                  <div className="w-full">
                    <div className="flex items-center justify-center rounded-xl w-[20%] bg-slate-50 p-3">
                      <ExtraInsumoButton
                        label={
                          spcData?.consumidor?.cpf
                            ? "Comprometimento de Gastos"
                            : "Comportamento de Gastos"
                        }
                        consultingLabel={consultingExtraInsumo?.label}
                        disabled={hasExtraInsumoInProgress}
                        blocked={extraConsultationExpired}
                        onConsultar={() =>
                          openExtraInsumoConfirmation({
                            label: spcData?.consumidor?.cpf
                              ? "Comprometimento de Gastos"
                              : "Comportamento de Gastos",
                            insumoId: "5224",
                          })
                        }
                      />
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>

          {consultingExtraInsumo &&
            [
              "Pontualidade de Pagamento",
              "Comprometimento de Gastos",
              "Comportamento de Gastos",
            ].includes(consultingExtraInsumo.label) && (
              <div className="mt-4 flex items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-medium text-blue-700">
                <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-blue-600 border-t-transparent" />
                Consultando {consultingExtraInsumo.label}...
              </div>
            )}

          {extraInsumoErrorLabel &&
            ["Pontualidade de Pagamento", "Comportamento de Gastos"].includes(
              extraInsumoErrorLabel,
            ) && (
              <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                {extraInsumoErrorMessage}
              </div>
            )}
        </div>

        )}

        {showFinancialBehavior && <InformacoesPositivasSection spcData={spcData} />}

        {isInsumoRequested("5256") && (
        <div id="section-operacoes-scr" className="mb-4 rounded-xl border border-gray-200 bg-white p-5">
            <h2 className="text-sm font-semibold text-gray-700">Operações no SCR</h2>
            {hasScrData && !unavailableExtraInsumos.includes("Opera??es no SCR") ? (
            <div className="mt-4 grid grid-cols-4 divide-x divide-gray-100">
              <div className="pr-4">
                <h3 className="text-xs font-semibold text-gray-600">Quantidade</h3>
                <p className="mt-2 text-base font-bold text-gray-600">{scrOperacao.resumoQuantidadeTotal ?? scrOperacao.quantidade ?? "-"}</p>
              </div>
              <div className="px-4">
                <h3 className="text-xs font-semibold text-gray-600">Início de Relacionamento</h3>
                <p className="mt-2 text-base font-bold text-gray-600">{formatDate(String(scrOperacao["data-inicio-relacionamento"] ?? ""))}</p>
              </div>
              <div className="px-4">
                <h3 className="text-xs font-semibold text-gray-600">Valor Contratado</h3>
                <p className="mt-2 text-base font-bold text-gray-600">{formatCurrency(scrOperacao["valor-total-contratado-inicial"])} a {formatCurrency(scrOperacao["valor-total-contratado-final"])}</p>
              </div>
              <div className="pl-4">
                <h3 className="text-xs font-semibold text-gray-600">Instituições</h3>
                <p className="mt-2 text-base font-bold text-gray-600">{scrOperacao["quantidade-instituicao-scr"] ?? "-"}</p>
              </div>
            </div>
            ) : (
              <div className="mt-4">
                {defaultInsumos.includes("5256") || unavailableExtraInsumos.includes("Operações no SCR") ? (
                  <span className="text-xs font-semibold text-gray-500">Não há dados disponíveis</span>
                ) : (
                  <ExtraInsumoButton
                    label="Operações no SCR"
                    consultingLabel={consultingExtraInsumo?.label}
                    disabled={hasExtraInsumoInProgress || !canBuyInsumo("5256")}
                    blocked={extraConsultationExpired}
                    onConsultar={() => openExtraInsumoConfirmation({ label: "Operações no SCR", insumoId: "5256" })}
                  />
                )}
              </div>
            )}
            {extraInsumoErrorLabel === "Operações no SCR" && (
              <p className="mt-4 text-xs text-red-700">{extraInsumoErrorMessage}</p>
            )}
          </div>
        )}

        {isInsumoRequested("5257") && hasHistoricoScr && (
          <HistoricoOperacoesScrSection
            spcData={spcData}
            scorePj={scorePj}
            getScoreColor={getScoreColor}
          />
        )}

        {!readOnly && (
          <InsumosAdicionaisSection
            groups={insumosAdicionaisGroups}
            consultedIds={consultedInsumoIds}
            isConsulting={consultingInsumosAdicionais}
            disabled={hasExtraInsumoInProgress}
            blocked={extraConsultationExpired}
            errorMessage={insumosAdicionaisError}
            onSubmit={openInsumosAdicionaisConfirmation}
          />
        )}

        <QuickNavigationSection
          showAdditionalScores={remainingScoreCandidates.length > 0}
          showFinancialBehavior={showFinancialBehavior}
          showQuadroSocial={hasQuadroSocialData(spcData, isInsumoRequested)}
          showGovernanca={hasGovernancaData(spcData, isInsumoRequested)}
        />
      </div>
    </>
  );
}
