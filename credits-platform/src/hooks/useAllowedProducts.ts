import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";

import { PRODUCTS } from "@/constants/products";
import { type ProductTrial, readProductTrials } from "@/hooks/useProductTrial";

/** Produto como aparece no menu: tela do código, nome e ordem do banco quando disponíveis. */
export interface MenuProduct {
  code: string;
  label: string;
  path: string;
  /** Presente quando o produto está em degustação na empresa selecionada. */
  trial?: ProductTrial;
}

const API_URL = import.meta.env.VITE_API_URL;
const SELECTED_COMPANY_STORAGE_KEY = "credits-platform-selected-company";
const AUTH_USER_STORAGE_KEY = "credits-platform-auth-user";
const COMPANY_CHANGE_EVENT = "credits-platform-company-change";

function readAllowedProducts(): MenuProduct[] {
  try {
    const selectedCompany = localStorage.getItem(SELECTED_COMPANY_STORAGE_KEY);
    const storedUser = localStorage.getItem(AUTH_USER_STORAGE_KEY);

    if (!selectedCompany || !storedUser) return [];

    const selected = JSON.parse(selectedCompany) as { id?: string };
    const user = JSON.parse(storedUser) as {
      companies?: Array<{ id?: string; products?: string[] }>;
    };
    const company = user.companies?.find((item) => item.id === selected.id);

    if (!company) return [];

    // Sessões abertas antes do vínculo de produtos não trazem a lista:
    // mostra todos e deixa o backend decidir até o próximo login.
    if (!Array.isArray(company.products)) return [...PRODUCTS];

    const trials = readProductTrials();
    return PRODUCTS.filter((product) => company.products!.includes(product.code)).map((product) =>
      trials[product.code] ? { ...product, trial: trials[product.code] } : product,
    );
  } catch {
    return [];
  }
}

/** Produtos ativos com nome e ordem do banco (tabela products). */
async function fetchProductCatalog(): Promise<Array<{ code: string; name: string }>> {
  const response = await fetch(`${API_URL}/api/products`);
  const data = await response.json();
  if (!response.ok) throw new Error(data?.message || "Não foi possível carregar os produtos.");
  return data.products ?? [];
}

/**
 * Produtos liberados para a empresa selecionada no cabeçalho, na ordem e com o nome do banco.
 * Produto inativo fica de fora. Se o catálogo não carregar, usa a ordem e os nomes do código.
 */
// TODO(mock-produtos): REMOVER quando o 678 estiver cadastrado na tabela `products` e liberado nas empresas.
// Mock temporário para testar o 678: todos os produtos de PRODUCTS (com a ordem e os nomes do código)
// aparecem para qualquer empresa. Ignora o catálogo de /api/products e o `company.products` do login.
// As degustações continuam vindo do login.
function readMockProducts(): MenuProduct[] {
  const trials = readProductTrials();
  return PRODUCTS.map((product) =>
    trials[product.code] ? { ...product, trial: trials[product.code] } : product,
  );
}

export function useAllowedProducts(): MenuProduct[] {
  const [mockProducts, setMockProducts] = useState(readMockProducts);

  useEffect(() => {
    const update = () => setMockProducts(readMockProducts());

    window.addEventListener("storage", update);
    window.addEventListener(COMPANY_CHANGE_EVENT, update);
    return () => {
      window.removeEventListener("storage", update);
      window.removeEventListener(COMPANY_CHANGE_EVENT, update);
    };
  }, []);

  return mockProducts;

  // Implementação real (restaurar ao remover o mock acima):
  //
  // const [allowedProducts, setAllowedProducts] = useState(readAllowedProducts);
  //
  // useEffect(() => {
  //   const update = () => setAllowedProducts(readAllowedProducts());
  //
  //   window.addEventListener("storage", update);
  //   window.addEventListener(COMPANY_CHANGE_EVENT, update);
  //   return () => {
  //     window.removeEventListener("storage", update);
  //     window.removeEventListener(COMPANY_CHANGE_EVENT, update);
  //   };
  // }, []);
  //
  // const { data: catalog } = useQuery({
  //   queryKey: ["product-catalog"],
  //   queryFn: fetchProductCatalog,
  //   staleTime: 60_000,
  //   gcTime: 5 * 60_000,
  // });
  //
  // return useMemo(() => {
  //   if (!catalog) return allowedProducts;
  //
  //   const allowedByCode = new Map(allowedProducts.map((product) => [product.code, product]));
  //   return catalog.flatMap((item) => {
  //     const product = allowedByCode.get(item.code);
  //     return product ? [{ ...product, label: item.name }] : [];
  //   });
  // }, [allowedProducts, catalog]);
}
