import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { fixture, reviewTestCommand } from "./helpers.js";
import { OperationService } from "../server/services/operationService.js";
import { IntegrationSimulation } from "../server/integrations/simulation.js";
import type {
  NfceRequest,
  PixRequest,
  SimulationGateway,
} from "../server/integrations/contracts.js";
import type { Command } from "../shared/commands.js";

let f: Awaited<ReturnType<typeof fixture>>;
let simulation: IntegrationSimulation;
let productId: string;
async function run(command: Command) {
  const commandId = randomUUID();
  return new OperationService(f.db).execute(f.actors.Gerente, {
    commandId,
    command: await reviewTestCommand(f.db, command, commandId),
  });
}
before(async () => {
  f = await fixture();
  simulation = new IntegrationSimulation(f.db);
  productId = (
    await run({
      type: "product.create",
      name: "Água",
      priceCents: 600,
      costCents: 200,
      unit: "UN",
      stockControl: false,
    })
  ).id;
  await run({ type: "shift.open", openingCents: 10000 });
});
after(async () => {
  await f?.close();
});

async function createOrder(tableNumber: number) {
  const order = await run({ type: "order.open", tableNumber });
  await run({
    type: "order.send",
    orderId: order.id,
    expectedVersion: 1,
    items: [{ productId, quantityMilli: 1000, note: "" }],
  });
  return order.id;
}
function pixInput(orderId: string) {
  return {
    id: randomUUID(),
    orderId,
    expectedVersion: 2,
    amountCents: 600,
    discountCents: 0,
    service: false,
    accountRef: "conta-ficticia",
    provider: "sandbox-local",
  };
}

test("PIX mantém a identidade da cobrança após timeout e nunca confirma venda automaticamente", async () => {
  const input = pixInput(await createOrder(1));
  const [first, second] = await Promise.all([
    simulation.preparePix(input),
    simulation.preparePix(input),
  ]);
  assert.equal(first.id, second.id);
  await assert.rejects(
    simulation.preparePix({ ...input, id: randomUUID() }),
    /já existe tentativa PIX/i,
  );
  await assert.rejects(
    simulation.preparePix({ ...input, amountCents: 500 }),
    /já existe tentativa PIX/i,
  );

  let submissions = 0;
  let lookups = 0;
  const gateway: SimulationGateway<PixRequest> = {
    provider: input.provider,
    submit: async () => {
      submissions++;
      throw Error("resposta perdida");
    },
    lookup: async (reference, request) => {
      lookups++;
      assert.equal(reference, input.id);
      assert.equal(request.amountCents, 600);
      return {
        reference,
        status: "confirmed",
        amountCents: 600,
        accountRef: input.accountRef,
        paymentId: "pix-teste-1",
      };
    },
  };
  await assert.rejects(
    simulation.pix(input.id, gateway, "submit"),
    /resposta perdida/,
  );
  assert.equal(
    (await simulation.pix(input.id, gateway, "submit")).status,
    "pending",
  );
  assert.equal(
    (await new IntegrationSimulation(f.db).pix(input.id, gateway, "lookup"))
      .status,
    "completed",
  );
  assert.equal(
    (await simulation.pix(input.id, gateway, "lookup")).external_id,
    "pix-teste-1",
  );
  assert.equal(submissions, 1);
  assert.equal(lookups, 1);
  assert.equal(
    (await f.db.pool.query("SELECT count(*) AS n FROM sales")).rows[0].n,
    0,
  );
});

test("PIX com valor divergente ou identificador externo repetido fica em revisão", async () => {
  for (const [tableNumber, amountCents, expected] of [
    [2, 600, "completed"],
    [3, 599, "review"],
    [5, 600, "review"],
  ] as const) {
    const input = pixInput(await createOrder(tableNumber));
    await simulation.preparePix(input);
    const confirm: SimulationGateway<PixRequest>["submit"] = async (
      reference,
    ) => ({
      reference,
      status: "confirmed",
      accountRef: input.accountRef,
      amountCents,
      paymentId: "pix-teste-duplicado",
    });
    const result = await simulation.pix(
      input.id,
      { provider: input.provider, submit: confirm, lookup: confirm },
      "submit",
    );
    assert.equal(result.status, expected);
    assert.equal(
      result.external_id,
      expected === "completed" ? "pix-teste-duplicado" : null,
    );
  }
});

test("uma comanda alterada entre o preparo e o envio exige nova cotação", async () => {
  const input = pixInput(await createOrder(6));
  await simulation.preparePix(input);
  await run({
    type: "order.send",
    orderId: input.orderId,
    expectedVersion: 2,
    items: [{ productId, quantityMilli: 1000, note: "" }],
  });
  const unexpected = async () => {
    throw Error("Adaptador não deveria ser chamado");
  };
  const gateway = {
    provider: input.provider,
    submit: unexpected,
    lookup: unexpected,
  };
  assert.equal(
    (await simulation.pix(input.id, gateway, "submit")).status,
    "rejected",
  );
  const fresh = await simulation.preparePix({
    ...input,
    id: randomUUID(),
    expectedVersion: 3,
  });
  assert.equal(fresh.request.totalCents, 1200);
});

test("NFC-e usa o snapshot da venda e recupera autorização simulada sem criar documento oficial", async () => {
  const orderId = await createOrder(4);
  const sale = await run({
    type: "sale.pay",
    orderId,
    expectedVersion: 2,
    discountCents: 0,
    service: false,
    payments: [{ method: "dinheiro", amountCents: 600, reference: "" }],
  });
  const input = {
    id: randomUUID(),
    saleId: sale.id,
    provider: "svrs-simulada",
  };
  const prepared = await simulation.prepareNfce(input);
  assert.deepEqual(prepared.request.target, {
    uf: "DF",
    model: 65,
    environment: "simulation",
  });
  assert.equal(prepared.request.snapshot.items[0].unitCents, 600);
  await assert.rejects(
    simulation.prepareNfce({ ...input, id: randomUUID() }),
    /já possui trabalho fiscal/i,
  );
  const gateway: SimulationGateway<NfceRequest> = {
    provider: input.provider,
    submit: async (reference) => ({ reference, status: "pending" }),
    lookup: async (reference, request) => ({
      reference,
      status: "authorized",
      totalCents: request.totalCents,
      protocol: "SIMULADO-1",
    }),
  };
  assert.equal(
    (await simulation.nfce(input.id, gateway, "submit")).status,
    "pending",
  );
  const result = await new IntegrationSimulation(f.db).nfce(
    input.id,
    gateway,
    "lookup",
  );
  assert.equal(result.status, "completed");
  assert.equal(result.external_id, "SIMULADO-1");
  assert.equal(
    (await f.db.pool.query("SELECT count(*) AS n FROM fiscal_documents"))
      .rows[0].n,
    0,
  );
});
