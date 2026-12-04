import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { businessDate } from "../shared/domain.js";
import type { Command } from "../shared/commands.js";
import { fixture } from "../tests/helpers.js";

const validationDir = fileURLToPath(
  new URL("../.validation", import.meta.url),
);

async function run() {
  const f = await fixture();
  const headers = { "x-fecho-request": "1" };
  try {
    const login = await f.app.inject({
      method: "POST",
      url: "/v1/auth/login",
      headers,
      payload: { username: "user0", credential: "test-password-123" },
    });
    assert.equal(login.statusCode, 200, login.body);
    const cookie = "fecho=" + login.cookies[0].value;
    const exec = (command: Command) =>
      f.app.inject({
        method: "POST",
        url: "/v1/commands",
        headers: { ...headers, cookie },
        payload: { commandId: randomUUID(), command },
      });

    // 1. Verificar migrações aplicadas (compatibilidade de versão)
    const migrations = (
      await f.db.pool.query<{ version: string }>(
        "SELECT version FROM schema_migrations ORDER BY version",
      )
    ).rows.map((r) => r.version);
    assert.ok(migrations.length >= 14, "Migrações esperadas não aplicadas.");

    // 2. Carga inicial assistida
    const imported = await exec({
      type: "catalog.import",
      reason: "Carga inicial assistida do ensaio de implantação",
      items: [
        {
          externalId: "PIL-01",
          name: "Chopp Pilsen 500ml",
          kind: "revenda",
          unit: "UN",
          priceCents: 1400,
          costCents: 550,
          stockControl: true,
          quantityMilli: 50000,
          minimumMilli: 10000,
        },
      ],
    });
    assert.equal(imported.statusCode, 200, imported.body);

    const stateRes = await f.app.inject({
      url: "/v1/state",
      headers: { cookie },
    });
    assert.equal(stateRes.statusCode, 200);
    const state = stateRes.json();
    const product = state.products.find(
      (p: { name: string }) => p.name === "Chopp Pilsen 500ml",
    );
    assert.ok(product, "Produto importado deve aparecer no estado.");

    // 3. Turno de referência: abertura -> comanda -> envio -> pagamento -> fechamento
    const openShift = await exec({
      type: "shift.open",
      openingCents: 10000,
      openingReason: "Abertura de ensaio de implantação",
    });
    assert.equal(openShift.statusCode, 200, openShift.body);
    const shiftId = openShift.json().id;

    const orderRes = await exec({ type: "order.open", tableNumber: 1 });
    const orderId = orderRes.json().id;
    await exec({
      type: "order.send",
      orderId,
      expectedVersion: 1,
      items: [{ productId: product.id, quantityMilli: 2000, note: "" }],
    });
    await exec({
      type: "sale.pay",
      orderId,
      expectedVersion: 2,
      shiftId,
      expectedShiftVersion: 1,
      discountCents: 0,
      service: false,
      payments: [{ method: "dinheiro", amountCents: 2800, reference: "" }],
    });
    const closeShift = await exec({
      type: "shift.close",
      shiftId,
      expectedVersion: 2,
      countedCents: 12800,
      retainedCents: 10000,
      handover: "Gerente ensaio",
      reason: "Fechamento sem divergência",
    });
    assert.equal(closeShift.statusCode, 200, closeShift.body);

    // 4. Pacote verificável diário e validação SHA-256
    const today = businessDate(new Date());
    const pkgRes = await f.app.inject({
      url: `/v1/reports/daily?date=${today}&format=package`,
      headers: { cookie },
    });
    assert.equal(pkgRes.statusCode, 200, pkgRes.body);
    const pkg = pkgRes.json();
    assert.equal(pkgRes.headers["x-fecho-sha256"], pkg.packageSha256);
    for (const file of pkg.files) {
      const digest = createHash("sha256").update(file.content).digest("hex");
      assert.equal(digest, file.sha256);
    }

    // 5. Ficha diária preenchida para o piloto
    await mkdir(validationDir, { recursive: true });
    const sheet = [
      "# Ficha diária de acompanhamento — Ensaio de implantação",
      "",
      "| Data/turno | Operadores/terminais | Vendas/total | Divergências de caixa/estoque | Documentos externos pendentes | Tempo de atendimento/fechamento | Queda WAN/LAN | Último backup/restauração | Falhas/chamados e responsável |",
      "|---|---|---|---|---|---|---|---|---|",
      `| ${today} / Turno 1 | 1 Gerente / Terminal ensaio | 1 venda · R$ 28,00 | R$ 0,00 (gaveta) / 0 (estoque) | ${pkg.summary.fiscalPending} pendente(s) | Simulado (< 1s) | Nenhuma (ensaio isolado) | ${migrations.length} migrações · SHA256 ${pkg.packageSha256.slice(0, 12)} | Sem bloqueadores · Responsável técnico |`,
      "",
    ].join("\n");
    await writeFile(resolve(validationDir, "ficha-diaria-ensaio.md"), sheet);
    await writeFile(
      resolve(validationDir, "pilot-readiness-result.json"),
      JSON.stringify(
        {
          ok: true,
          date: today,
          migrationsCount: migrations.length,
          packageSha256: pkg.packageSha256,
          files: pkg.files.map(
            (file: { filename: string; bytes: number; sha256: string }) => ({
              filename: file.filename,
              bytes: file.bytes,
              sha256: file.sha256,
            }),
          ),
        },
        null,
        2,
      ),
    );
    console.log(
      JSON.stringify({
        ok: true,
        migrations: migrations.length,
        packageSha256: pkg.packageSha256,
      }),
    );
  } finally {
    await f.close();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
