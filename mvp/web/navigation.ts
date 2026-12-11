import type { Role } from "../shared/domain.js";
import { hasPermission, NAV_ITEM_PERMISSION } from "../shared/rbac.js";

export type NavItem = {
  id: string;
  label: string;
  title: string;
  keywords: string[];
  roles: readonly Role[];
  trainingOnly?: boolean;
};

export type NavGroup = {
  id: string;
  label: string;
  items: readonly NavItem[];
};

/**
 * Registro declarativo de navegação (pronto para evoluir de roles para permissões RBAC).
 * Ordem: frente de loja (1 clique) -> operação -> retaguarda.
 */
export const NAV_GROUPS: readonly NavGroup[] = [
  {
    id: "salao",
    label: "Salão",
    items: [
      {
        id: "salão",
        label: "Atendimento",
        title: "Atendimento da casa",
        keywords: ["salao", "mesas", "comandas", "pdv", "pedidos", "atendimento"],
        roles: ["Gerente", "Caixa", "Garçom"],
      },
    ],
  },
  {
    id: "cozinha",
    label: "Cozinha",
    items: [
      {
        id: "cozinha",
        label: "Fila KDS",
        title: "Fila da cozinha",
        keywords: ["cozinha", "kds", "preparo", "tickets", "fila"],
        roles: ["Gerente", "Cozinha", "Garçom", "Caixa"],
      },
      {
        id: "produção",
        label: "Produção (OP)",
        title: "Produção em lote (OP)",
        keywords: ["producao", "op", "ordem", "lote", "bloco k", "perdas", "ficha"],
        roles: ["Gerente", "Cozinha", "Contador"],
      },
    ],
  },
  {
    id: "caixa",
    label: "Caixa",
    items: [
      {
        id: "caixa",
        label: "Caixa Atual",
        title: "Caixa atual",
        keywords: ["caixa", "turno", "sangria", "suprimento", "abertura", "fechamento"],
        roles: ["Gerente", "Caixa"],
      },
      {
        id: "vendas",
        label: "Vendas & NFC-e",
        title: "Vendas e documentos fiscais",
        keywords: ["vendas", "nfce", "nota", "cupom", "estorno", "danfe", "fiscal"],
        roles: ["Gerente", "Caixa", "Contador"],
      },
      {
        id: "conferência",
        label: "Conferência de Caixas",
        title: "Conferência de caixas",
        keywords: ["conferencia", "turnos", "fechados", "auditoria", "quebra"],
        roles: ["Gerente", "Caixa", "Contador"],
      },
      {
        id: "gestão",
        label: "Resumo do Dia",
        title: "Conferência do dia",
        keywords: ["gestao", "resumo", "dia", "conciliacao", "diario"],
        roles: ["Gerente", "Caixa", "Contador"],
      },
    ],
  },
  {
    id: "financeiro",
    label: "Financeiro",
    items: [
      {
        id: "pagar",
        label: "Contas a Pagar",
        title: "Contas a pagar",
        keywords: ["pagar", "despesas", "fornecedores", "boletos", "vencimentos", "financeiro"],
        roles: ["Gerente", "Caixa", "Contador"],
      },
      {
        id: "fiado",
        label: "Fiado & Clientes",
        title: "Clientes e recebimentos",
        keywords: ["fiado", "clientes", "receber", "credito", "debito", "recebimentos"],
        roles: ["Gerente", "Caixa", "Contador"],
      },
      {
        id: "bancos",
        label: "Contas & Bancos",
        title: "Contas bancárias, cofre e extrato",
        keywords: ["bancos", "contas", "cofre", "c6", "extrato", "tesouraria", "transferencia", "saldo"],
        roles: ["Gerente", "Caixa", "Contador"],
      },
      {
        id: "recebiveis",
        label: "Recebíveis de Cartão",
        title: "Agenda de recebíveis de cartão e liquidação",
        keywords: ["recebiveis", "cartao", "mdr", "antecipacao", "liquidacao", "adquirente", "c6 pay"],
        roles: ["Gerente", "Caixa", "Contador"],
      },
      {
        id: "conciliacao",
        label: "Conciliação Bancária",
        title: "Conciliação bancária (OFX e CSV)",
        keywords: ["conciliacao", "ofx", "csv", "extrato", "banco", "c6", "pareamento"],
        roles: ["Gerente", "Contador"],
      },
    ],
  },
  {
    id: "relatorios",
    label: "Relatórios",
    items: [
      {
        id: "relatórios",
        label: "Relatórios",
        title: "Relatórios gerenciais e contábeis",
        keywords: ["relatorios", "dre", "abc", "contador", "zip", "pdf", "excel", "bloco h", "bloco k"],
        roles: ["Gerente", "Caixa", "Contador"],
      },
    ],
  },
  {
    id: "cadastros",
    label: "Cadastros",
    items: [
      {
        id: "cadastros",
        label: "Produtos & Estoque",
        title: "Produtos, estoque e estabelecimento",
        keywords: ["produtos", "estoque", "fichas", "inventario", "ncm", "estabelecimento", "empresa", "cadastros"],
        roles: ["Gerente"],
      },
      {
        id: "entradas",
        label: "Entradas NF-e",
        title: "Entrada de mercadorias",
        keywords: ["entradas", "nfe", "xml", "compras", "mercadorias", "estoque"],
        roles: ["Gerente"],
      },
      {
        id: "pagamentos",
        label: "Formas de Pagamento",
        title: "Formas de pagamento, bandeiras e taxas",
        keywords: ["pagamentos", "cartao", "bandeira", "taxa", "mdr", "tef", "pix", "debito", "credito", "adquirente"],
        roles: ["Gerente", "Contador"],
      },
      {
        id: "equipe",
        label: "Equipe & Acessos",
        title: "Pessoas e acessos",
        keywords: ["equipe", "usuarios", "perfis", "terminais", "auditoria", "senhas"],
        roles: ["Gerente"],
      },
      {
        id: "laboratório",
        label: "Laboratório Fiscal",
        title: "Laboratório de treinamento",
        keywords: ["laboratorio", "treinamento", "classificacao", "fiscal"],
        roles: ["Gerente"],
        trainingOnly: true,
      },
    ],
  },
];

export function visibleNavGroups(
  role: Role,
  training: boolean,
  permissions?: string[],
): NavGroup[] {
  const actor = { role, permissions };
  const result: NavGroup[] = [];
  for (const group of NAV_GROUPS) {
    const items = group.items.filter((item) => {
      if (item.trainingOnly && !training) return false;
      const perm = NAV_ITEM_PERMISSION[item.id];
      if (perm) return hasPermission(actor, perm);
      return item.roles.includes(role);
    });
    if (items.length > 0) {
      result.push({ ...group, items });
    }
  }
  return result;
}

export function findNavContext(
  groups: readonly NavGroup[],
  pageId: string,
): { group: NavGroup; item: NavItem } | null {
  for (const group of groups) {
    const item = group.items.find((i) => i.id === pageId);
    if (item) return { group, item };
  }
  return null;
}
