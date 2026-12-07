import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";

import type { InsumoGroup } from "@/constants/insumo-groups/types";

type TypeDocument = "CPF" | "CNPJ";
type InputsByProduct = Record<string, Partial<Record<TypeDocument, string[]>>>;

/** Insumos que não podem ser consultados. `none` indica que não há nenhum bloqueio. */
export interface DisabledInsumos {
  has: (id: string) => boolean;
  none: boolean;
}

const API_URL = import.meta.env.VITE_API_URL;
const SELECTED_COMPANY_STORAGE_KEY = "credits-platform-selected-company";
const AUTH_USER_STORAGE_KEY = "credits-platform-auth-user";
const COMPANY_CHANGE_EVENT = "credits-platform-company-change";
const NOTHING_DISABLED: DisabledInsumos = { has: () => false, none: true };

/** Insumos desligados em cada produto (tela de Produtos do manager). */
async function fetchProductDisabledInputs(): Promise<InputsByProduct> {
  const response = await fetch(`${API_URL}/api/products/disabled-inputs`);
  const data = await response.json();
  if (!response.ok) throw new Error(data?.message || "Não foi possível carregar os insumos.");
  return data.products ?? {};
}

/**
 * Insumos habilitados para a empresa selecionada (vêm do login, em `companies[].enabledInputs`).
 * `undefined` quando a sessão é anterior a essa configuração: aí só o backend decide.
 */
function readCompanyEnabledInputs(): InputsByProduct | undefined {
  try {
    const selectedCompany = localStorage.getItem(SELECTED_COMPANY_STORAGE_KEY);
    const storedUser = localStorage.getItem(AUTH_USER_STORAGE_KEY);
    if (!selectedCompany || !storedUser) return undefined;

    const selected = JSON.parse(selectedCompany) as { id?: string };
    const user = JSON.parse(storedUser) as {
      companies?: Array<{ id?: string; enabledInputs?: InputsByProduct }>;
    };

    return user.companies?.find((company) => company.id === selected.id)?.enabledInputs;
  } catch {
    return undefined;
  }
}

function useCompanyEnabledInputs(enabled: boolean): InputsByProduct | undefined {
  const [value, setValue] = useState(() => (enabled ? readCompanyEnabledInputs() : undefined));

  useEffect(() => {
    if (!enabled) return;

    const update = () => setValue(readCompanyEnabledInputs());
    update();
    window.addEventListener("storage", update);
    window.addEventListener(COMPANY_CHANGE_EVENT, update);
    return () => {
      window.removeEventListener("storage", update);
      window.removeEventListener(COMPANY_CHANGE_EVENT, update);
    };
  }, [enabled]);

  return value;
}

/**
 * Insumos opcionais que não podem ser consultados no produto e tipo de documento:
 * os desligados no produto (tela de Produtos) e os que não estão habilitados para a empresa selecionada.
 * Enquanto carrega (ou se falhar) a parte do produto fica vazia: o backend recusa de qualquer jeito.
 */
export function useDisabledInsumos(
  productCode: string,
  typeDocument: TypeDocument | undefined,
  options: { enabled?: boolean } = {},
): DisabledInsumos {
  const enabled = options.enabled ?? true;

  const { data } = useQuery({
    queryKey: ["product-disabled-inputs"],
    queryFn: fetchProductDisabledInputs,
    staleTime: 60_000,
    gcTime: 5 * 60_000,
    enabled,
  });
  const companyEnabled = useCompanyEnabledInputs(enabled);

  const productDisabledCodes = typeDocument ? data?.[productCode]?.[typeDocument] : undefined;
  const companyProduct = companyEnabled?.[productCode];
  // Produto presente na configuração da empresa: só os listados para o tipo estão habilitados.
  const companyEnabledCodes =
    typeDocument && companyProduct ? companyProduct[typeDocument] ?? [] : undefined;

  return useMemo(() => {
    if (!productDisabledCodes?.length && !companyEnabledCodes) return NOTHING_DISABLED;

    const productDisabled = new Set(productDisabledCodes ?? []);
    const companyAllowed = companyEnabledCodes ? new Set(companyEnabledCodes) : undefined;

    return {
      has: (id: string) =>
        productDisabled.has(id) || (companyAllowed !== undefined && !companyAllowed.has(id)),
      none: false,
    };
  }, [productDisabledCodes, companyEnabledCodes]);
}

/** Tira dos grupos os insumos bloqueados e descarta os grupos que ficarem vazios. */
export function removeDisabledInsumos<T extends InsumoGroup>(groups: T[], disabled: DisabledInsumos): T[] {
  if (disabled.none) return groups;

  return groups
    .map((group) => ({ ...group, items: group.items.filter((item) => !disabled.has(item.id)) }))
    .filter((group) => group.items.length > 0);
}
