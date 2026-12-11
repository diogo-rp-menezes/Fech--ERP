"""Exporta a matriz e reúne os capítulos em um HTML navegável."""

import argparse
import csv
import re
import subprocess
from pathlib import Path
from tempfile import TemporaryDirectory


ROOT = Path(__file__).resolve().parent
CHAPTERS = {
    "01-escopo.md": "escopo",
    "02-matriz.md": "matriz",
    "03-requisitos-e-casos.md": "requisitos",
    "04-engenharia.md": "engenharia",
    "05-conformidade-e-entrega.md": "conformidade",
    "06-diagramas.md": "diagramas",
    "plano-execucao-local.md": "plano-local",
}
STYLE = """
<style>
html { color: #18392e; background: #f7f8f4; }
body {
  max-width: 76rem; margin: auto; padding: 2rem clamp(1rem, 4vw, 3rem);
  font: 1rem/1.5 system-ui, sans-serif;
}
a, a:visited { color: #17604b; }
header { text-align: left; margin-bottom: 2rem; }
nav#TOC { padding: 1rem; background: #e8efe9; border-radius: .6rem; }
nav#TOC > ul { display: grid; grid-template-columns: repeat(3, 1fr); gap: 1rem; margin: 0; }
nav#TOC > ul > li > a { font-weight: 650; }
nav#TOC a:hover { text-decoration: underline; }
table { display: block; overflow-x: auto; font-size: .86em; }
th, td { vertical-align: top; }
figure { margin: 1.5rem 0; background: white; }
figure img { display: block; margin: auto; }
figcaption { text-align: center; padding: .5rem; }
@media (max-width: 700px) {
  nav#TOC > ul { grid-template-columns: 1fr; }
}
@media print {
  html { background: white; }
  body { padding: 0; }
  figure, tr { break-inside: avoid; }
  table { display: table; font-size: .72em; }
}
</style>
"""


def write_csv(matrix):
    lines = matrix.splitlines()
    header = next(line for line in lines if line.startswith("| ID | Origem |"))
    capabilities = [line for line in lines if line.startswith("| CAP-")]
    with (ROOT / "matriz-rastreabilidade.csv").open("w", encoding="utf-8-sig", newline="") as stream:
        writer = csv.writer(stream, delimiter=";")
        for line in [header, *capabilities]:
            writer.writerow([cell.strip() for cell in line.strip("|").split("|")])


def build_html(documents):
    readme = (ROOT / "README.md").read_text(encoding="utf-8")
    index = readme.split("\n", 1)[1].split("\nO [dossiê HTML]", 1)[0].strip()
    sections = [index]
    for name, anchor in CHAPTERS.items():
        title, body = documents[name].split("\n", 1)
        if name == "02-matriz.md":
            body = re.sub(r"\| (UC-\d{2}) \|$", lambda m: f"| [{m[1]}](#{m[1].lower()}) |", body, flags=re.M)
        if name == "03-requisitos-e-casos.md":
            body = re.sub(r"^### (UC-\d{2}).*$", lambda m: f"{m[0]} {{#{m[1].lower()}}}", body, flags=re.M)
        sections.append(f"{title} {{#{anchor}}}\n{body}")
    markdown = "\n\n".join(sections)
    for name, anchor in CHAPTERS.items():
        markdown = markdown.replace(f"]({name})", f"](#{anchor})")
    with TemporaryDirectory(prefix="fecho-dossie-") as temp:
        header = Path(temp) / "estilo.html"
        header.write_text(STYLE, encoding="utf-8")
        subprocess.run(
            [
                "pandoc", "--from=markdown", "--to=html5", "--standalone", "--embed-resources",
                "--toc", "--toc-depth=2", "--metadata=lang:pt-BR",
                "--metadata=title:Fechô ERP — referência de produto e engenharia",
                "--include-in-header", str(header), "--output=Fecho-ERP-dossie.html",
            ],
            cwd=ROOT, input=markdown.encode("utf-8"), check=True,
        )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--plantuml-jar", type=Path, help="Atualiza os SVGs antes de exportar.")
    args = parser.parse_args()
    if args.plantuml_jar:
        subprocess.run(
            ["java", "-jar", str(args.plantuml_jar.resolve()), "-charset", "UTF-8", "-tsvg", "-failfast2", "uml/*.puml"],
            cwd=ROOT, check=True,
        )
    documents = {name: (ROOT / name).read_text(encoding="utf-8") for name in CHAPTERS}
    write_csv(documents["02-matriz.md"])
    build_html(documents)


if __name__ == "__main__":
    main()
