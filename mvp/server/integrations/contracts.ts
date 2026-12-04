import type { OrderItem, Payment } from "../../shared/domain.js";

export type PixRequest = {
  orderId: string;
  orderVersion: number;
  amountCents: number;
  totalCents: number;
  accountRef: string;
};

export type NfceRequest = {
  saleId: string;
  target: { uf: "DF"; model: 65; environment: "simulation" };
  totalCents: number;
  snapshot: { items: OrderItem[]; discountCents: number; serviceCents: number };
  payments: Payment[];
};

export type IntegrationResult =
  | { reference: string; status: "pending" }
  | { reference: string; status: "rejected"; code: string }
  | {
      reference: string;
      status: "confirmed";
      amountCents: number;
      accountRef: string;
      paymentId: string;
    }
  | {
      reference: string;
      status: "authorized";
      totalCents: number;
      protocol: string;
    };

// A referência local existe antes de chamar o adaptador. Um adaptador real
// precisará persistir a identidade de consulta do provedor antes de transmitir.
export interface SimulationGateway<Request> {
  readonly provider: string;
  submit(reference: string, request: Request): Promise<IntegrationResult>;
  lookup(reference: string, request: Request): Promise<IntegrationResult>;
}
