import { useEffect, useState } from "react";

/** Degustação do produto na empresa: período (AAAA-MM-DD, inclusivo) e máximo de consultas. */
export interface ProductTrial {
  startsAt: string;
  endsAt: string;
  maxConsultations: number;
}

const SELECTED_COMPANY_STORAGE_KEY = "credits-platform-selected-company";
const AUTH_USER_STORAGE_KEY = "credits-platform-auth-user";
const COMPANY_CHANGE_EVENT = "credits-platform-company-change";

/** Degustações da empresa selecionada, por código de produto (vêm do login). */
export function readProductTrials(): Record<string, ProductTrial> {
  try {
    const selectedCompany = localStorage.getItem(SELECTED_COMPANY_STORAGE_KEY);
    const storedUser = localStorage.getItem(AUTH_USER_STORAGE_KEY);
    if (!selectedCompany || !storedUser) return {};

    const selected = JSON.parse(selectedCompany) as { id?: string };
    const user = JSON.parse(storedUser) as {
      companies?: Array<{ id?: string; productTrials?: Record<string, ProductTrial> }>;
    };

    return user.companies?.find((company) => company.id === selected.id)?.productTrials ?? {};
  } catch {
    return {};
  }
}

/** AAAA-MM-DD → DD/MM/AAAA. */
export function formatTrialDate(value: string) {
  const [year, month, day] = value.split("-");
  return `${day}/${month}/${year}`;
}

export function trialDescription(trial: ProductTrial) {
  return `Produto em degustação de ${formatTrialDate(trial.startsAt)} a ${formatTrialDate(trial.endsAt)}, com até ${trial.maxConsultations} consultas.`;
}

/** Degustação do produto na empresa selecionada, ou `undefined` se não estiver em degustação. */
export function useProductTrial(productCode: string): ProductTrial | undefined {
  const [trials, setTrials] = useState(readProductTrials);

  useEffect(() => {
    const update = () => setTrials(readProductTrials());
    window.addEventListener("storage", update);
    window.addEventListener(COMPANY_CHANGE_EVENT, update);
    return () => {
      window.removeEventListener("storage", update);
      window.removeEventListener(COMPANY_CHANGE_EVENT, update);
    };
  }, []);

  return trials[productCode];
}
