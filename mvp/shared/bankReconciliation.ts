export type StatementLineStatus = "pendente" | "conciliado" | "ignorado";

export type MatchSuggestion =
  | {
      kind: "transaction";
      score: number;
      label: string;
      detail: string;
      transactionId: string;
      transactionDate: string;
      amountCents: number;
    }
  | {
      kind: "receivable_batch";
      score: number;
      label: string;
      detail: string;
      receivableIds: string[];
      expectedDate: string;
      amountCents: number;
    }
  | {
      kind: "payable";
      score: number;
      label: string;
      detail: string;
      payableId: string;
      expectedVersion: number;
      dueDate: string;
      remainingCents: number;
    };

export interface BankStatementLineRow {
  id: string;
  statement_id: string;
  account_id: string;
  fitid: string;
  posted_date: string;
  amount_cents: number;
  memo: string;
  trn_type: string;
  status: StatementLineStatus;
  matched_transaction_id: string | null;
  matched_description: string | null;
  reconciled_at: string | null;
  ignore_reason: string;
  suggestions: MatchSuggestion[];
}

export interface BankStatementSummary {
  accountId: string;
  accountName: string;
  erpBalanceCents: number;
  lastBankBalanceCents: number | null;
  differenceCents: number | null;
  pendingCount: number;
  reconciledCount: number;
  ignoredCount: number;
  statementsCount: number;
}
