/**
 * 678 SPC + POSITIVO INTERMEDIÁRIA PJ: "Retorno padrão" insumos from the product documentation.
 * The back end always returns them, so they are never offered as optional nor sent in the request.
 * Only 78, 49, 23, 5224, 5227, 5256 and 5249 change the result page; the others are base SPC data.
 */
export const SPC_POSITIVO_INTERMEDIARIA_PJ_DEFAULT_INSUMOS = [
  "1", // consumidor
  "4", // endereco-cep-consultado
  "8", // spc
  "9", // cheque-lojista
  "15", // ccf
  "17", // protesto
  "19", // alerta-documento
  "21", // consulta-realizada
  "23", // socio
  "48", // capital-social
  "49", // administrador
  "55", // pendencia-financeira
  "64", // atividade-empresa
  "68", // cheque-consulta-online-srs
  "78", // spc-score-12-meses
  "5224", // indice-comportamento-gastos-cadastro-positivo
  "5227", // indice-pontualidade-pagamento-cadastro-positivo
  "5233", // dados-adicionais-de-contato
  "5249", // insumo-gasto-estimado-pj-atualizado
  "5256", // insumo-operacao-scr
];

/** CNPJ catalog insumos that are not in the product's "Retorno opcional" list. */
export const SPC_POSITIVO_INTERMEDIARIA_PJ_EXCLUDED_INSUMOS = [
  "5229", // Score PJ
  "5265", // Participação no Mercado de Capitais
  "5267", // Quantidade de funcionários
];
