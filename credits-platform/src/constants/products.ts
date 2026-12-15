/**
 * Telas de cada produto no menu "Crédito e Risco". O `code` é o da tabela `products` do backend.
 * Fica no código porque cada produto tem páginas próprias: um produto novo na tabela só aparece aqui
 * depois que suas telas forem criadas.
 */
export const PRODUCTS = [
  { code: "325", label: "325 - SPC MAXI", path: "/credito-risco/325-spc-maxi" },
  {
    code: "629",
    label: "629 - SPC POSITIVO INTERMEDIÁRIO PJ",
    path: "/credito-risco/629-spc-positivo-intermediario-pj",
  },
  { code: "695", label: "695 - SPC MAIS", path: "/credito-risco/695-spc-mais" },
  {
    code: "668",
    label: "668 - SPC AVANÇADA PJ",
    path: "/credito-risco/668-spc-avancada-pj",
  },
  {
    code: "323",
    label: "323 - NOVO SPC MIX MAIS",
    path: "/credito-risco/323-novo-spc-mix-mais",
  },
  {
    code: "337",
    label: "337 - SPC RELATÓRIO PJ",
    path: "/credito-risco/337-spc-relatorio-pj",
  },
  {
    code: "678",
    label: "678 - SPC + POSITIVO INTERMEDIÁRIA PJ",
    path: "/credito-risco/678-spc-positivo-intermediaria-pj",
  },
] as const;

export type Product = (typeof PRODUCTS)[number];

/** Produto dono da rota (a página de consulta ou a de resultado). */
export function findProductByPath(location: string): Product | undefined {
  return PRODUCTS.find(
    (product) => location === product.path || location === `${product.path}/resultado`,
  );
}
