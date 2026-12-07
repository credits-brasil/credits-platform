import { formatTrialDate, trialDescription, useProductTrial } from "@/hooks/useProductTrial";

/** Selo no cabeçalho da tela de consulta quando o produto está em degustação na empresa selecionada. */
export function ProductTrialBadge({ productCode }: { productCode: string }) {
  const trial = useProductTrial(productCode);

  if (!trial) return null;

  return (
    <p
      className="inline-flex rounded-full border border-amber-300/50 bg-amber-400/20 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-amber-200"
      title={trialDescription(trial)}
    >
      Degustação até {formatTrialDate(trial.endsAt)} · até {trial.maxConsultations} consultas
    </p>
  );
}
