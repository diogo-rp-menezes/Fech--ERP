import { randomUUID } from "node:crypto";
import type { PoolClient } from "pg";
import { OperationRepository } from "../repositories/OperationRepository.js";
import { ensure, type Actor } from "../../shared/domain.js";
import type { Command } from "../../shared/commands.js";

async function syncProductBarcodes(
  c: PoolClient,
  productId: string,
  barcodes?: { barcode: string; label?: string }[],
) {
  if (barcodes === undefined) return;
  const normalized: { barcode: string; lower: string; label: string }[] = [];
  const seen = new Set<string>();
  for (const item of barcodes) {
    const barcode = item.barcode.trim();
    const lower = barcode.toLowerCase();
    ensure(
      !seen.has(lower),
      `Código de barras repetido neste produto: ${barcode}.`,
    );
    seen.add(lower);
    normalized.push({
      barcode,
      lower,
      label: (item.label ?? "").trim(),
    });
  }
  if (normalized.length > 0) {
    const conflicts = (
      await c.query<{ barcode: string; name: string }>(
        `SELECT pb.barcode, p.name
           FROM product_barcodes pb
           JOIN products p ON p.id = pb.product_id
          WHERE lower(pb.barcode) = ANY($1::text[])
            AND pb.product_id <> $2
          LIMIT 1`,
        [normalized.map((b) => b.lower), productId],
      )
    ).rows;
    ensure(
      conflicts.length === 0,
      conflicts.length > 0
        ? `Código de barras ${conflicts[0].barcode} já está vinculado ao produto ${conflicts[0].name}.`
        : "",
      409,
    );
  }
  await c.query("DELETE FROM product_barcodes WHERE product_id=$1", [
    productId,
  ]);
  for (const item of normalized) {
    await c.query(
      "INSERT INTO product_barcodes(id, product_id, barcode, label) VALUES($1, $2, $3, $4)",
      [randomUUID(), productId, item.barcode, item.label],
    );
  }
}
function configuration(
  fields: {
    kind?: string;
    route?: string;
    minimumMilli?: number;
    stockControl: boolean;
    unit: string;
  },
  previous?: { kind: string; route: string; minimum_quantity: string },
) {
  const kind = fields.kind ?? previous?.kind ?? "revenda",
    route =
      fields.route ??
      previous?.route ??
      (["servico", "insumo"].includes(kind) ? "nenhum" : "cozinha");
  const minimum =
    fields.minimumMilli ??
    Math.round(Number(previous?.minimum_quantity ?? 0) * 1000);
  ensure(
    fields.unit !== "UN" || minimum % 1000 === 0,
    "Mínimo em UN exige quantidade inteira.",
  );
  ensure(
    kind !== "insumo" || (fields.stockControl && route === "nenhum"),
    "Insumo exige controle de estoque e não vai à produção.",
  );
  ensure(
    kind !== "servico" ||
      (!fields.stockControl && fields.unit === "UN" && route === "nenhum"),
    "Serviço não controla estoque nem gera preparo.",
  );
  ensure(
    kind !== "preparado" || (fields.unit === "UN" && route !== "nenhum"),
    "Preparado exige ficha por UN e destino de produção.",
  );
  return { kind, route, minimum };
}
export async function handleCatalog(
  repo: OperationRepository,
  actor: Actor,
  command: Extract<
    Command,
    {
      type:
        | "catalog.import"
        | "catalog.seedDemo"
        | "product.create"
        | "product.update"
        | "product.merge"
        | "recipe.set"
        | "stock.adjust";
    }
  >,
): Promise<{ id: string; [key: string]: unknown }> {
  const c = repo.client;
  const id = randomUUID();
  switch (command.type) {
    case "catalog.seedDemo": {
      const prefix = "fecho-demo-v1:";
      const references = ["agua", "ingrediente", "porcao", "fracionado"].map(
        (x) => prefix + x,
      );
      const existing = (
        await c.query(
          "SELECT id,external_id FROM products WHERE external_id=ANY($1)",
          [references],
        )
      ).rows;
      if (existing.length) {
        ensure(
          existing.length === references.length,
          "Carga de ensaio incompleta. Revise os produtos existentes; nenhum saldo foi alterado.",
          409,
        );
        return { id: actor.id, imported: 0, reused: true };
      }
      await handleCatalog(repo, actor, {
        type: "catalog.import",
        reason: "Carga explícita de ensaio v1",
        items: [
          {
            externalId: prefix + "agua",
            name: "ENSAIO · Água mineral",
            priceCents: 600,
            costCents: 200,
            unit: "UN",
            stockControl: true,
            quantityMilli: 24000,
          },
          {
            externalId: prefix + "ingrediente",
            name: "ENSAIO · Ingrediente da porção",
            priceCents: 0,
            costCents: 2000,
            unit: "KG",
            stockControl: true,
            quantityMilli: 5000,
          },
          {
            externalId: prefix + "porcao",
            name: "ENSAIO · Porção preparada",
            priceCents: 3000,
            costCents: 500,
            unit: "UN",
            stockControl: false,
            quantityMilli: 0,
          },
          {
            externalId: prefix + "fracionado",
            name: "ENSAIO · Produto por peso",
            priceCents: 4000,
            costCents: 2000,
            unit: "KG",
            stockControl: true,
            quantityMilli: 10000,
          },
        ],
      });
      const rows = (
        await c.query(
          "SELECT id,external_id FROM products WHERE external_id=ANY($1)",
          [references],
        )
      ).rows;
      await handleCatalog(repo, actor, {
        type: "recipe.set",
        productId: rows.find((p) => p.external_id === prefix + "porcao").id,
        expectedVersion: 1,
        components: [
          {
            productId: rows.find(
              (p) => p.external_id === prefix + "ingrediente",
            ).id,
            quantityMilli: 250,
          },
        ],
      });
      await c.query(
        "UPDATE products SET kind='insumo',route='nenhum' WHERE external_id=$1",
        [prefix + "ingrediente"],
      );
      await c.query("UPDATE products SET route='balcao' WHERE external_id=$1", [
        prefix + "agua",
      ]);
      return { id: actor.id, imported: 4 };
    }
    case "catalog.import": {
      ensure(
        new Set(command.items.map((p) => p.externalId)).size ===
          command.items.length,
        "Referência externa repetida no arquivo.",
      );
      for (const item of command.items) {
        const config = configuration(item);
        ensure(
          item.unit !== "UN" || item.quantityMilli % 1000 === 0,
          "Produto UN exige quantidade inteira.",
        );
        ensure(
          item.stockControl || item.quantityMilli === 0,
          "Produto sem controle não recebe saldo.",
        );
        ensure(
          !(
            await c.query("SELECT 1 FROM products WHERE external_id=$1", [
              item.externalId,
            ])
          ).rowCount,
          "Referência já importada: " + item.externalId,
          409,
        );
        const productId = randomUUID();
        await c.query(
          "INSERT INTO products(id,external_id,name,price_cents,cost_cents,unit,stock_control,kind,route,minimum_quantity) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::numeric/1000)",
          [
            productId,
            item.externalId,
            item.name,
            item.priceCents,
            item.costCents,
            item.unit,
            item.stockControl,
            config.kind,
            config.route,
            config.minimum,
          ],
        );
        if (item.quantityMilli)
          await repo.stock(
            productId,
            item.quantityMilli,
            "saldo_inicial",
            command.reason,
          );
      }
      return { id: actor.id, imported: command.items.length };
    }

    case "product.create": {
      const config = configuration(command);
      await c.query(
        "INSERT INTO products(id,name,price_cents,cost_cents,unit,stock_control,kind,route,minimum_quantity) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9::numeric/1000)",
        [
          id,
          command.name,
          command.priceCents,
          command.costCents,
          command.unit,
          command.stockControl,
          config.kind,
          config.route,
          config.minimum,
        ],
      );
      await syncProductBarcodes(c, id, command.barcodes);
      return { id };
    }

    case "product.update": {
      const p = await repo.one("products", command.productId);
      repo.version(p, command.expectedVersion);
      if (
        p.unit !== command.unit ||
        p.stock_control !== command.stockControl ||
        p.active !== command.active
      )
        ensure(
          !(
            await c.query(
              "SELECT 1 FROM inventory_counts WHERE product_id=$1 AND status IN ('counting','recorded')",
              [p.id],
            )
          ).rowCount,
          "Existe contagem aberta. Conclua ou cancele antes de alterar unidade, controle ou situação.",
          409,
        );
      const config = configuration(command, p);
      const ownRecipe = (
        await c.query(
          "SELECT 1 FROM recipe_components WHERE product_id=$1 LIMIT 1",
          [p.id],
        )
      ).rowCount;
      const usedAsIngredient = (
        await c.query(
          "SELECT 1 FROM recipe_components WHERE component_id=$1 LIMIT 1",
          [p.id],
        )
      ).rowCount;
      ensure(
        !ownRecipe || (config.kind === "preparado" && command.unit === "UN"),
        "Produto com ficha deve permanecer preparado e por unidade.",
      );
      ensure(
        !usedAsIngredient ||
          (command.active &&
            command.stockControl &&
            ["revenda", "insumo"].includes(config.kind) &&
            command.unit === p.unit),
        "Ingrediente de ficha deve permanecer ativo, com estoque e mesma unidade. Revise as fichas antes de alterar.",
      );
      if (config.kind !== p.kind) {
        const revendaInsumoSwap =
          ["revenda", "insumo"].includes(p.kind) &&
          ["revenda", "insumo"].includes(config.kind);
        const hasOrders = Boolean(
          (
            await c.query(
              "SELECT 1 FROM orders WHERE items @> $1::jsonb LIMIT 1",
              [JSON.stringify([{ productId: p.id }])],
            )
          ).rowCount,
        );
        const hasStockMoves = revendaInsumoSwap
          ? false
          : Boolean(
              (
                await c.query(
                  "SELECT 1 FROM stock_movements WHERE product_id=$1 LIMIT 1",
                  [p.id],
                )
              ).rowCount,
            );
        ensure(
          !hasOrders && !hasStockMoves,
          "Preserve o tipo de produto com histórico; cadastre outro item para nova operação.",
        );
      }
      ensure(
        p.unit === command.unit || Number(p.quantity) === 0,
        "Zere e confira o estoque antes de trocar a unidade.",
      );
      ensure(
        p.stock_control === command.stockControl || Number(p.quantity) === 0,
        "Confira o saldo antes de mudar o controle de estoque.",
      );
      await c.query(
        "UPDATE products SET name=$2,price_cents=$3,cost_cents=$4,unit=$5,stock_control=$6,active=$7,kind=$8,route=$9,minimum_quantity=$10::numeric/1000,version=version+1 WHERE id=$1",
        [
          p.id,
          command.name,
          command.priceCents,
          command.costCents,
          command.unit,
          command.stockControl,
          command.active,
          config.kind,
          config.route,
          config.minimum,
        ],
      );
      await syncProductBarcodes(c, p.id, command.barcodes);
      return { id: p.id };
    }

    case "product.merge": {
      ensure(
        command.sourceProductId !== command.targetProductId,
        "Selecione dois produtos diferentes para unificar.",
      );
      // Bloqueio em ordem determinística de UUID para evitar deadlocks
      const [firstId, secondId] =
        command.sourceProductId < command.targetProductId
          ? [command.sourceProductId, command.targetProductId]
          : [command.targetProductId, command.sourceProductId];
      const first = await repo.one("products", firstId);
      const second = await repo.one("products", secondId);
      const source =
        first.id === command.sourceProductId ? first : second;
      const target =
        first.id === command.targetProductId ? first : second;

      repo.version(source, command.sourceExpectedVersion);
      repo.version(target, command.targetExpectedVersion);

      ensure(source.active, "O produto duplicado já está inativo.");
      ensure(target.active, "O produto principal precisa estar ativo.");
      ensure(
        source.unit === target.unit,
        `Unidades incompatíveis (${source.unit} ≠ ${target.unit}). Só é possível unificar produtos com a mesma unidade.`,
      );
      ensure(
        source.stock_control === target.stock_control,
        "Os dois produtos precisam ter a mesma configuração de controle de estoque.",
      );

      // Bloqueia se houver operação aberta usando o produto duplicado
      const openOrder = await c.query(
        "SELECT 1 FROM orders WHERE status='aberta' AND items @> $1::jsonb LIMIT 1",
        [JSON.stringify([{ productId: source.id }])],
      );
      ensure(
        !openOrder.rowCount,
        "Há comanda aberta contendo o produto duplicado. Encerre ou cancele a comanda antes de unificar.",
      );

      const openInventory = await c.query(
        "SELECT 1 FROM inventory_counts WHERE product_id=$1 AND status='open' LIMIT 1",
        [source.id],
      );
      ensure(
        !openInventory.rowCount,
        "Há contagem de inventário aberta para o produto duplicado. Conclua ou cancele antes de unificar.",
      );

      const openProduction = await c.query(
        "SELECT 1 FROM production_orders WHERE product_id=$1 AND status='em_producao' LIMIT 1",
        [source.id],
      );
      ensure(
        !openProduction.rowCount,
        "Há ordem de produção em andamento para o produto duplicado. Finalize ou cancele antes de unificar.",
      );

      const sourceOwnRecipe = await c.query(
        "SELECT 1 FROM recipe_components WHERE product_id=$1 LIMIT 1",
        [source.id],
      );
      ensure(
        !sourceOwnRecipe.rowCount,
        "O produto duplicado possui ficha técnica própria. Limpe a ficha antes de unificar.",
      );

      // Migra vínculos de fichas técnicas onde o duplicado era usado como ingrediente
      const usedInRecipes = (
        await c.query<{ product_id: string; quantity: string }>(
          "SELECT product_id, quantity FROM recipe_components WHERE component_id=$1 FOR UPDATE",
          [source.id],
        )
      ).rows;
      let migratedRecipesCount = 0;
      for (const rec of usedInRecipes) {
        ensure(
          rec.product_id !== target.id,
          "Não é possível unificar um ingrediente com o próprio produto preparado que o utiliza.",
        );
        const existingTargetComp = (
          await c.query<{ quantity: string }>(
            "SELECT quantity FROM recipe_components WHERE product_id=$1 AND component_id=$2",
            [rec.product_id, target.id],
          )
        ).rows[0];
        await c.query(
          "DELETE FROM recipe_components WHERE product_id=$1 AND component_id=$2",
          [rec.product_id, source.id],
        );
        if (existingTargetComp) {
          const sumMilli =
            Math.round(Number(existingTargetComp.quantity) * 1000) +
            Math.round(Number(rec.quantity) * 1000);
          await c.query(
            "DELETE FROM recipe_components WHERE product_id=$1 AND component_id=$2",
            [rec.product_id, target.id],
          );
          await c.query(
            "INSERT INTO recipe_components(product_id, component_id, quantity) VALUES($1,$2,$3::numeric/1000)",
            [rec.product_id, target.id, sumMilli],
          );
        } else {
          await c.query(
            "INSERT INTO recipe_components(product_id, component_id, quantity) VALUES($1,$2,$3::numeric)",
            [rec.product_id, target.id, rec.quantity],
          );
        }
        migratedRecipesCount += 1;
      }

      // Transferência de saldo + recálculo de custo médio ponderado
      const sourceQtyMilli = Math.round(Number(source.quantity) * 1000);
      const targetQtyMilli = Math.round(Number(target.quantity) * 1000);
      let weightedCostCents = Number(target.cost_cents);

      if (source.stock_control && sourceQtyMilli > 0) {
        const totalQtyMilli = targetQtyMilli + sourceQtyMilli;
        weightedCostCents = Number(
          (BigInt(targetQtyMilli) * BigInt(target.cost_cents) +
            BigInt(sourceQtyMilli) * BigInt(source.cost_cents) +
            BigInt(Math.floor(totalQtyMilli / 2))) /
            BigInt(totalQtyMilli),
        );
        const mergeOutReason =
          `Unificação para ${target.name}: ${command.reason}`.slice(0, 240);
        const mergeInReason =
          `Unificação de ${source.name}: ${command.reason}`.slice(0, 240);

        await repo.stock(
          source.id,
          -sourceQtyMilli,
          "unificacao_saida",
          mergeOutReason,
        );
        await c.query("UPDATE products SET cost_cents=$2 WHERE id=$1", [
          target.id,
          weightedCostCents,
        ]);
        await repo.stock(
          target.id,
          sourceQtyMilli,
          "unificacao_entrada",
          mergeInReason,
        );
      }

      // Transfere códigos de barras do produto duplicado para o destino
      await c.query(
        "UPDATE product_barcodes SET product_id=$2 WHERE product_id=$1",
        [source.id, target.id],
      );

      // Inativa o produto duplicado (preservando 100% do histórico)
      await c.query(
        "UPDATE products SET active=false, version=version+1 WHERE id=$1",
        [source.id],
      );

      return {
        id: target.id,
        sourceId: source.id,
        targetId: target.id,
        transferredMilli: sourceQtyMilli,
        newTargetQuantityMilli: targetQtyMilli + sourceQtyMilli,
        weightedCostCents,
        migratedRecipesCount,
      };
    }

    case "recipe.set": {
      const p = await repo.one("products", command.productId);
      repo.version(p, command.expectedVersion);
      ensure(
        p.unit === "UN" &&
          (p.kind === "preparado" ||
            (!p.stock_control && !["servico", "insumo"].includes(p.kind))),
        "Ficha técnica exige produto preparado ou por unidade sem controle direto.",
      );
      ensure(
        new Set(command.components.map((x) => x.productId)).size ===
          command.components.length,
        "Ingrediente repetido.",
      );
      ensure(
        !(
          await c.query(
            "SELECT 1 FROM recipe_components WHERE component_id=$1",
            [p.id],
          )
        ).rowCount,
        "Ingrediente de outra ficha não pode ter ficha própria.",
      );
      for (const part of command.components) {
        const ingredient = await repo.one("products", part.productId);
        ensure(
          ingredient.id !== p.id &&
            ingredient.active &&
            ingredient.stock_control,
          "Ingrediente inválido.",
        );
        ensure(
          !(
            await c.query(
              "SELECT 1 FROM recipe_components WHERE product_id=$1",
              [ingredient.id],
            )
          ).rowCount,
          "Ficha aninhada não entra no MVP.",
        );
        ensure(
          ingredient.unit !== "UN" || part.quantityMilli % 1000 === 0,
          "Ingrediente UN exige quantidade inteira.",
        );
      }
      await c.query("DELETE FROM recipe_components WHERE product_id=$1", [
        p.id,
      ]);
      for (const part of command.components)
        await c.query(
          "INSERT INTO recipe_components VALUES($1,$2,$3::numeric/1000)",
          [p.id, part.productId, part.quantityMilli],
        );
      await c.query(
        "UPDATE products SET kind='preparado',route=CASE WHEN route='nenhum' THEN 'cozinha' ELSE route END,version=version+1 WHERE id=$1",
        [p.id],
      );
      return { id: p.id };
    }

    case "stock.adjust": {
      const p = await repo.one("products", command.productId);
      repo.version(p, command.expectedVersion);
      if (command.kind === "contagem")
        ensure(
          !(
            await c.query(
              "SELECT 1 FROM inventory_counts WHERE product_id=$1 AND status IN ('counting','recorded')",
              [p.id],
            )
          ).rowCount,
          "Existe contagem de inventário em andamento. Conclua ou cancele essa contagem.",
          409,
        );
      ensure(p.stock_control, "Produto sem controle direto de estoque.");
      ensure(
        p.unit !== "UN" || command.quantityMilli % 1000 === 0,
        "Produto UN exige quantidade inteira.",
      );
      const current = Math.round(Number(p.quantity) * 1000);
      const delta =
        command.kind === "contagem"
          ? command.quantityMilli - current
          : command.quantityMilli * (command.kind === "perda" ? -1 : 1);
      if (
        command.kind === "entrada" &&
        command.unitCostCents !== undefined &&
        delta > 0
      ) {
        const weighted = Number(
          (BigInt(current) * BigInt(p.cost_cents) +
            BigInt(delta) * BigInt(command.unitCostCents) +
            BigInt(Math.floor((current + delta) / 2))) /
            BigInt(current + delta),
        );
        await c.query("UPDATE products SET cost_cents=$2 WHERE id=$1", [
          p.id,
          weighted,
        ]);
      }
      await repo.stock(p.id, delta, command.kind, command.reason);
      return { id: p.id };
    }
  }
}
