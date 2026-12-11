import { execFileSync } from "node:child_process";
import { readFile, writeFile, unlink } from "node:fs/promises";
import { createHash, randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
const root = fileURLToPath(new URL("../../", import.meta.url));
const files = [
  ...new Set(
    execFileSync(
      "git",
      ["ls-files", "--cached", "--others", "--exclude-standard", "-z"],
      { cwd: root, encoding: "utf8" },
    )
      .split("\0")
      .filter(Boolean),
  ),
]
  .filter(
    (f) =>
      f !== "docs/atual/produto/mvp-baseline.json" &&
      !/^(legado|validacao|material-investidor)\//.test(f) &&
      /\.(js|cjs|mjs|ts|cts|tsx|css|json|yaml|yml|md|html|py|sql|sh|ps1|cmd|service|timer|xml|csv|puml|svg)$|(^|\/)Dockerfile$|(^|\/)\.(gitignore|gitattributes|dockerignore|env\.example)$/.test(
        f,
      ),
  )
  .sort();
const hashes = [];
for (const file of files) {
  const bytes = await readFile(resolve(root, file));
  hashes.push({
    file,
    bytes: bytes.length,
    sha256: createHash("sha256").update(bytes).digest("hex"),
  });
}
const result = {
  capturedAt: new Date().toISOString(),
  head: execFileSync("git", ["rev-parse", "HEAD"], {
    cwd: root,
    encoding: "utf8",
  }).trim(),
  note: "Baseline de fontes; inclui alterações preexistentes. Snapshot opcional em referência própria, preservando branch e índice atuais; mídias históricas ficam fora.",
  files: hashes,
};
if (process.argv.includes("--snapshot")) {
  const index = resolve(
    root,
    execFileSync(
      "git",
      ["rev-parse", "--git-path", "fecho-baseline-" + randomUUID() + ".index"],
      { cwd: root, encoding: "utf8" },
    ).trim(),
  );
  const env = { ...process.env, GIT_INDEX_FILE: index };
  const git = (args, input) =>
    execFileSync("git", args, {
      cwd: root,
      env,
      encoding: "utf8",
      ...(input === undefined ? {} : { input }),
    }).trim();
  try {
    git(["read-tree", "--empty"]);
    const entries = [];
    for (let i = 0; i < files.length; i += 40) {
      const batch = files.slice(i, i + 40);
      const objects = git([
        "hash-object",
        "--no-filters",
        "-w",
        "--",
        ...batch,
      ]).split("\n");
      batch.forEach((file, n) =>
        entries.push("100644 " + objects[n] + "\t" + file + "\0"),
      );
    }
    git(["update-index", "-z", "--index-info"], entries.join(""));
    const tree = git(["write-tree"]);
    const commit = git([
      "-c",
      "user.name=Fecho baseline",
      "-c",
      "user.email=baseline@localhost",
      "commit-tree",
      tree,
      "-p",
      result.head,
      "-m",
      "Snapshot das fontes para transição ao MVP; inclui trabalho preexistente.",
    ]);
    const ref =
      "refs/fecho/baselines/mvp-" +
      new Date().toISOString().replace(/[-:.]/g, "");
    git(["update-ref", ref, commit, "0".repeat(40)]);
    result.snapshot = { ref, commit, tree };
    process.stdout.write("Snapshot de fontes: " + ref + "\n");
  } finally {
    await unlink(index).catch((error) => {
      if (error.code !== "ENOENT") throw error;
    });
  }
}
await writeFile(
  new URL("../../docs/atual/produto/mvp-baseline.json", import.meta.url),
  JSON.stringify(result, null, 2) + "\n",
);
process.stdout.write("Baseline registrada: " + hashes.length + " arquivos.\n");
