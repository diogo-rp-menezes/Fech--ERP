import type { FiscalCode } from "./fiscalClassification.js";

export type NcmChapter = {
  code: string;
  section: string;
  title: string;
};

export type NcmSection = {
  code: string;
  roman: string;
  title: string;
  chapters: string[];
};

export const NCM_SECTIONS: readonly NcmSection[] = [
  {
    code: "I",
    roman: "Seção I",
    title: "Animais vivos e produtos do reino animal",
    chapters: ["01", "02", "03", "04", "05"],
  },
  {
    code: "II",
    roman: "Seção II",
    title: "Produtos do reino vegetal",
    chapters: ["06", "07", "08", "09", "10", "11", "12", "13", "14"],
  },
  {
    code: "III",
    roman: "Seção III",
    title:
      "Gorduras e óleos animais, vegetais ou de origem microbiana e produtos da sua dissociação; gorduras alimentícias elaboradas; ceras de origem animal ou vegetal",
    chapters: ["15"],
  },
  {
    code: "IV",
    roman: "Seção IV",
    title:
      "Produtos das indústrias alimentares; bebidas, líquidos alcoólicos e vinagres; tabaco e seus sucedâneos manufaturados",
    chapters: ["16", "17", "18", "19", "20", "21", "22", "23", "24"],
  },
  {
    code: "V",
    roman: "Seção V",
    title: "Produtos minerais",
    chapters: ["25", "26", "27"],
  },
  {
    code: "VI",
    roman: "Seção VI",
    title: "Produtos das indústrias químicas ou das indústrias conexas",
    chapters: [
      "28",
      "29",
      "30",
      "31",
      "32",
      "33",
      "34",
      "35",
      "36",
      "37",
      "38",
    ],
  },
  {
    code: "VII",
    roman: "Seção VII",
    title: "Plásticos e suas obras; borracha e suas obras",
    chapters: ["39", "40"],
  },
  {
    code: "VIII",
    roman: "Seção VIII",
    title:
      "Peles, couros, peles com pelo e obras destas matérias; artigos de correeiro ou de seleiro; artigos de viagem, bolsas e artefatos semelhantes; obras de tripa",
    chapters: ["41", "42", "43"],
  },
  {
    code: "IX",
    roman: "Seção IX",
    title:
      "Madeira, carvão vegetal e obras de madeira; cortiça e suas obras; obras de espartaria ou de cestaria",
    chapters: ["44", "45", "46"],
  },
  {
    code: "X",
    roman: "Seção X",
    title:
      "Pastas de madeira ou de outras matérias fibrosas celulósicas; papel ou cartão para reciclar; papel e suas obras",
    chapters: ["47", "48", "49"],
  },
  {
    code: "XI",
    roman: "Seção XI",
    title: "Matérias têxteis e suas obras",
    chapters: [
      "50",
      "51",
      "52",
      "53",
      "54",
      "55",
      "56",
      "57",
      "58",
      "59",
      "60",
      "61",
      "62",
      "63",
    ],
  },
  {
    code: "XII",
    roman: "Seção XII",
    title:
      "Calçados, chapéus e artefatos de uso semelhante, guarda-chuvas, guarda-sóis, bengalas, chicotes e suas partes; penas preparadas e suas obras; flores artificiais; obras de cabelo",
    chapters: ["64", "65", "66", "67"],
  },
  {
    code: "XIII",
    roman: "Seção XIII",
    title:
      "Obras de pedra, gesso, cimento, amianto, mica ou de matérias semelhantes; produtos cerâmicos; vidro e suas obras",
    chapters: ["68", "69", "70"],
  },
  {
    code: "XIV",
    roman: "Seção XIV",
    title:
      "Pérolas naturais ou cultivadas, pedras preciosas ou semipreciosas e semelhantes, metais preciosos e suas obras; bijuterias; moedas",
    chapters: ["71"],
  },
  {
    code: "XV",
    roman: "Seção XV",
    title: "Metais comuns e suas obras",
    chapters: [
      "72",
      "73",
      "74",
      "75",
      "76",
      "78",
      "79",
      "80",
      "81",
      "82",
      "83",
    ],
  },
  {
    code: "XVI",
    roman: "Seção XVI",
    title:
      "Máquinas e aparelhos, material elétrico e suas partes; aparelhos de gravação ou reprodução de som e imagens",
    chapters: ["84", "85"],
  },
  {
    code: "XVII",
    roman: "Seção XVII",
    title: "Material de transporte",
    chapters: ["86", "87", "88", "89"],
  },
  {
    code: "XVIII",
    roman: "Seção XVIII",
    title:
      "Instrumentos e aparelhos de óptica, fotografia, cinematografia, medida, controle ou precisão; instrumentos médico-cirúrgicos; relojoaria; instrumentos musicais",
    chapters: ["90", "91", "92"],
  },
  {
    code: "XIX",
    roman: "Seção XIX",
    title: "Armas e munições; suas partes e acessórios",
    chapters: ["93"],
  },
  {
    code: "XX",
    roman: "Seção XX",
    title: "Mercadorias e produtos diversos",
    chapters: ["94", "95", "96"],
  },
  {
    code: "XXI",
    roman: "Seção XXI",
    title: "Objetos de arte, de coleção e antiguidades",
    chapters: ["97"],
  },
];

export const NCM_CHAPTERS: readonly NcmChapter[] = [
  { code: "01", section: "I", title: "Animais vivos." },
  { code: "02", section: "I", title: "Carnes e miudezas, comestíveis." },
  {
    code: "03",
    section: "I",
    title:
      "Peixes e crustáceos, moluscos e outros invertebrados aquáticos.",
  },
  {
    code: "04",
    section: "I",
    title:
      "Leite e laticínios; ovos de aves; mel natural; produtos comestíveis de origem animal.",
  },
  {
    code: "05",
    section: "I",
    title:
      "Outros produtos de origem animal, não especificados nem compreendidos noutros Capítulos.",
  },
  {
    code: "06",
    section: "II",
    title: "Plantas vivas e produtos de floricultura.",
  },
  {
    code: "07",
    section: "II",
    title: "Produtos hortícolas, plantas, raízes e tubérculos, comestíveis.",
  },
  {
    code: "08",
    section: "II",
    title: "Fruta; cascas de citros (citrinos) e de melões.",
  },
  { code: "09", section: "II", title: "Café, chá, mate e especiarias." },
  { code: "10", section: "II", title: "Cereais." },
  {
    code: "11",
    section: "II",
    title:
      "Produtos da indústria de moagem; malte; amidos e féculas; inulina; glúten de trigo.",
  },
  {
    code: "12",
    section: "II",
    title:
      "Sementes e frutos oleaginosos; grãos, sementes e frutos diversos; plantas industriais ou medicinais; palhas e forragens.",
  },
  {
    code: "13",
    section: "II",
    title: "Gomas, resinas e outros sucos e extratos vegetais.",
  },
  {
    code: "14",
    section: "II",
    title: "Matérias para entrançar e outros produtos de origem vegetal.",
  },
  {
    code: "15",
    section: "III",
    title:
      "Gorduras e óleos animais, vegetais ou de origem microbiana; gorduras alimentícias elaboradas; ceras.",
  },
  {
    code: "16",
    section: "IV",
    title:
      "Preparações de carne, de peixes ou de crustáceos, moluscos ou outros invertebrados aquáticos.",
  },
  { code: "17", section: "IV", title: "Açúcares e produtos de confeitaria." },
  { code: "18", section: "IV", title: "Cacau e suas preparações." },
  {
    code: "19",
    section: "IV",
    title:
      "Preparações à base de cereais, farinhas, amidos, féculas ou leite; produtos de pastelaria.",
  },
  {
    code: "20",
    section: "IV",
    title:
      "Preparações de produtos hortícolas, fruta ou outras partes de plantas.",
  },
  { code: "21", section: "IV", title: "Preparações alimentícias diversas." },
  {
    code: "22",
    section: "IV",
    title: "Bebidas, líquidos alcoólicos e vinagres.",
  },
  {
    code: "23",
    section: "IV",
    title:
      "Resíduos e desperdícios das indústrias alimentares; alimentos preparados para animais.",
  },
  {
    code: "24",
    section: "IV",
    title: "Tabaco e seus sucedâneos manufaturados.",
  },
  {
    code: "25",
    section: "V",
    title: "Sal; enxofre; terras e pedras; gesso, cal e cimento.",
  },
  { code: "26", section: "V", title: "Minérios, escórias e cinzas." },
  {
    code: "27",
    section: "V",
    title:
      "Combustíveis minerais, óleos minerais e produtos da sua destilação; matérias betuminosas; ceras minerais.",
  },
  {
    code: "28",
    section: "VI",
    title:
      "Produtos químicos inorgânicos; compostos inorgânicos ou orgânicos de metais preciosos.",
  },
  { code: "29", section: "VI", title: "Produtos químicos orgânicos." },
  { code: "30", section: "VI", title: "Produtos farmacêuticos." },
  { code: "31", section: "VI", title: "Adubos (fertilizantes)." },
  {
    code: "32",
    section: "VI",
    title: "Extratos tanantes e tintoriais; tintas e vernizes; mástiques.",
  },
  {
    code: "33",
    section: "VI",
    title:
      "Óleos essenciais e resinoides; produtos de perfumaria ou de toucador preparados e preparações cosméticas.",
  },
  {
    code: "34",
    section: "VI",
    title:
      "Sabões, agentes orgânicos de superfície, preparações para lavagem, lubrificantes, ceras, velas.",
  },
  {
    code: "35",
    section: "VI",
    title: "Matérias albuminoides; produtos à base de amidos; colas; enzimas.",
  },
  {
    code: "36",
    section: "VI",
    title: "Pólvoras e explosivos; artigos de pirotecnia; fósforos.",
  },
  {
    code: "37",
    section: "VI",
    title: "Produtos para fotografia e cinematografia.",
  },
  { code: "38", section: "VI", title: "Produtos diversos das indústrias químicas." },
  { code: "39", section: "VII", title: "Plásticos e suas obras." },
  { code: "40", section: "VII", title: "Borracha e suas obras." },
  { code: "41", section: "VIII", title: "Peles, exceto as peles com pelo, e couros." },
  {
    code: "42",
    section: "VIII",
    title: "Obras de couro; artigos de viagem, bolsas e artefatos semelhantes.",
  },
  { code: "43", section: "VIII", title: "Peles com pelo e suas obras." },
  {
    code: "44",
    section: "IX",
    title: "Madeira, carvão vegetal e obras de madeira.",
  },
  { code: "45", section: "IX", title: "Cortiça e suas obras." },
  { code: "46", section: "IX", title: "Obras de espartaria ou de cestaria." },
  {
    code: "47",
    section: "X",
    title: "Pastas de madeira ou de outras matérias fibrosas celulósicas; papel para reciclar.",
  },
  {
    code: "48",
    section: "X",
    title: "Papel e cartão; obras de pasta de celulose, de papel ou de cartão.",
  },
  {
    code: "49",
    section: "X",
    title: "Livros, jornais, gravuras e outros produtos das indústrias gráficas.",
  },
  { code: "50", section: "XI", title: "Seda." },
  { code: "51", section: "XI", title: "Lã, pelos finos ou grosseiros; fios e tecidos de crina." },
  { code: "52", section: "XI", title: "Algodão." },
  { code: "53", section: "XI", title: "Outras fibras têxteis vegetais; fios de papel." },
  { code: "54", section: "XI", title: "Filamentos sintéticos ou artificiais." },
  { code: "55", section: "XI", title: "Fibras sintéticas ou artificiais, descontínuas." },
  { code: "56", section: "XI", title: "Pastas (ouates), feltros e falsos tecidos; cordéis, cordas e cabos." },
  { code: "57", section: "XI", title: "Tapetes e outros revestimentos para pisos, de matérias têxteis." },
  { code: "58", section: "XI", title: "Tecidos especiais; rendas; tapeçarias; passamanarias; bordados." },
  { code: "59", section: "XI", title: "Tecidos impregnados, revestidos, recobertos ou estratificados." },
  { code: "60", section: "XI", title: "Tecidos de malha." },
  { code: "61", section: "XI", title: "Vestuário e seus acessórios, de malha." },
  { code: "62", section: "XI", title: "Vestuário e seus acessórios, exceto de malha." },
  { code: "63", section: "XI", title: "Outros artefatos têxteis confeccionados; sortidos." },
  { code: "64", section: "XII", title: "Calçados, polainas e artefatos semelhantes; suas partes." },
  { code: "65", section: "XII", title: "Chapéus e artefatos de uso semelhante, e suas partes." },
  { code: "66", section: "XII", title: "Guarda-chuvas, sombrinhas, guarda-sóis, bengalas e suas partes." },
  { code: "67", section: "XII", title: "Penas e penugem preparadas; flores artificiais; obras de cabelo." },
  { code: "68", section: "XIII", title: "Obras de pedra, gesso, cimento, amianto, mica ou semelhantes." },
  { code: "69", section: "XIII", title: "Produtos cerâmicos." },
  { code: "70", section: "XIII", title: "Vidro e suas obras." },
  { code: "71", section: "XIV", title: "Pérolas naturais ou cultivadas, pedras preciosas, metais preciosos; bijuterias." },
  { code: "72", section: "XV", title: "Ferro fundido, ferro e aço." },
  { code: "73", section: "XV", title: "Obras de ferro fundido, ferro ou aço." },
  { code: "74", section: "XV", title: "Cobre e suas obras." },
  { code: "75", section: "XV", title: "Níquel e suas obras." },
  { code: "76", section: "XV", title: "Alumínio e suas obras." },
  { code: "78", section: "XV", title: "Chumbo e suas obras." },
  { code: "79", section: "XV", title: "Zinco e suas obras." },
  { code: "80", section: "XV", title: "Estanho e suas obras." },
  { code: "81", section: "XV", title: "Outros metais comuns; cermets; obras dessas matérias." },
  { code: "82", section: "XV", title: "Ferramentas, artefatos de cutelaria e talheres, de metais comuns." },
  { code: "83", section: "XV", title: "Obras diversas de metais comuns." },
  { code: "84", section: "XVI", title: "Reatores nucleares, caldeiras, máquinas, aparelhos e instrumentos mecânicos." },
  { code: "85", section: "XVI", title: "Máquinas, aparelhos e materiais elétricos, e suas partes." },
  { code: "86", section: "XVII", title: "Veículos e material para vias férreas ou semelhantes." },
  { code: "87", section: "XVII", title: "Veículos automóveis, tratores, ciclos e outros veículos terrestres." },
  { code: "88", section: "XVII", title: "Aeronaves e aparelhos espaciais, e suas partes." },
  { code: "89", section: "XVII", title: "Embarcações e estruturas flutuantes." },
  { code: "90", section: "XVIII", title: "Instrumentos e aparelhos de óptica, medida, controle ou precisão; médico-cirúrgicos." },
  { code: "91", section: "XVIII", title: "Artigos de relojoaria." },
  { code: "92", section: "XVIII", title: "Instrumentos musicais; suas partes e acessórios." },
  { code: "93", section: "XIX", title: "Armas e munições; suas partes e acessórios." },
  { code: "94", section: "XX", title: "Móveis; mobiliário médico-cirúrgico; colchoaria; aparelhos de iluminação." },
  { code: "95", section: "XX", title: "Brinquedos, jogos, artigos para divertimento ou para esporte." },
  { code: "96", section: "XX", title: "Obras diversas." },
  { code: "97", section: "XXI", title: "Objetos de arte, de coleção e antiguidades." },
];

const SECTION_BY_CODE = new Map(NCM_SECTIONS.map((s) => [s.code, s]));
const CHAPTER_BY_CODE = new Map(NCM_CHAPTERS.map((c) => [c.code, c]));

export function formatNcmCode(code: string): string {
  const digits = code.replace(/\D/g, "");
  if (digits.length === 8) {
    return `${digits.slice(0, 4)}.${digits.slice(4, 6)}.${digits.slice(6, 8)}`;
  }
  return code;
}

export function chapterOfNcm(code: string): string {
  return code.replace(/\D/g, "").slice(0, 2);
}

export function getNcmChapter(chapterCode: string): NcmChapter | undefined {
  return CHAPTER_BY_CODE.get(chapterCode);
}

export function getNcmSection(sectionCode: string): NcmSection | undefined {
  return SECTION_BY_CODE.get(sectionCode);
}

export function normalizeNcmText(value: string): string {
  return value
    .replace(/<[^>]+>/g, " ")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

const STOP_WORDS = new Set([
  "de",
  "da",
  "do",
  "das",
  "dos",
  "com",
  "sem",
  "para",
  "por",
  "em",
  "na",
  "no",
  "nas",
  "nos",
  "e",
  "ou",
  "a",
  "o",
  "as",
  "os",
  "um",
  "uma",
  "un",
  "cx",
  "pct",
  "pc",
  "lt",
  "kg",
  "gr",
  "ml",
  "lata",
  "pet",
  "garrafa",
  "pack",
  "display",
]);

function stemVariants(term: string): string[] {
  const variants = new Set<string>([term]);
  if (term.length >= 4) {
    if (term.endsWith("al")) variants.add(term.slice(0, -2) + "ais");
    if (term.endsWith("ais")) variants.add(term.slice(0, -3) + "al");
    if (term.endsWith("el")) variants.add(term.slice(0, -2) + "eis");
    if (term.endsWith("ol")) variants.add(term.slice(0, -2) + "ois");
    if (term.endsWith("ao")) variants.add(term.slice(0, -2) + "oes");
    if (term.endsWith("oes")) variants.add(term.slice(0, -3) + "ao");
    if (term.endsWith("es") && term.length >= 5) variants.add(term.slice(0, -2));
    if (term.endsWith("s")) variants.add(term.slice(0, -1));
    else variants.add(term + "s");
  }
  return [...variants];
}

export type NcmSearchOptions = {
  q?: string;
  section?: string;
  chapter?: string;
  exact?: boolean;
  limit?: number;
};

export function searchNcmEntries(
  entries: readonly FiscalCode[],
  options: NcmSearchOptions,
): FiscalCode[] {
  const limit = Math.min(Math.max(options.limit ?? 50, 1), 200);
  let pool: readonly FiscalCode[] = entries;

  if (options.chapter) {
    const ch = options.chapter.trim().padStart(2, "0");
    pool = pool.filter((e) => chapterOfNcm(e.code) === ch);
  } else if (options.section) {
    const sec = SECTION_BY_CODE.get(options.section.trim().toUpperCase());
    if (!sec) return [];
    const allowed = new Set(sec.chapters);
    pool = pool.filter((e) => allowed.has(chapterOfNcm(e.code)));
  }

  const rawQ = (options.q ?? "").trim();
  if (!rawQ) {
    return pool.slice(0, limit);
  }

  // Busca por código numérico (com ou sem pontos)
  if (/^[\d.]+$/.test(rawQ)) {
    const digits = rawQ.replaceAll(".", "");
    const starts = pool.filter((e) => e.code.startsWith(digits));
    if (starts.length >= limit) return starts.slice(0, limit);
    const contains = pool.filter(
      (e) => !e.code.startsWith(digits) && e.code.includes(digits),
    );
    return [...starts, ...contains].slice(0, limit);
  }

  const normalizedQ = normalizeNcmText(rawQ);
  if (options.exact) {
    return pool
      .filter((e) => normalizeNcmText(e.description).includes(normalizedQ))
      .slice(0, limit);
  }

  const allTokens = normalizedQ
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 2);
  const meaningful = allTokens.filter(
    (t) => !STOP_WORDS.has(t) && !/^\d+(?:ml|g|gr|kg|l|un)$/.test(t) && !/^\d+$/.test(t),
  );
  const queryTerms = meaningful.length > 0 ? meaningful : allTokens;
  if (queryTerms.length === 0) return pool.slice(0, limit);

  const termVariants = queryTerms.map((t) => stemVariants(t));
  const scored: { entry: FiscalCode; score: number; matched: number }[] = [];

  for (const entry of pool) {
    const desc = normalizeNcmText(entry.description);
    let matched = 0;
    let score = 0;

    for (const variants of termVariants) {
      let termScore = 0;
      for (const v of variants) {
        const idx = desc.indexOf(v);
        if (idx !== -1) {
          const boundaryBefore = idx === 0 || !/[a-z0-9]/.test(desc[idx - 1]);
          termScore = Math.max(termScore, boundaryBefore ? 4 : 2);
        }
      }
      if (termScore > 0) {
        matched += 1;
        score += termScore;
      }
    }

    if (matched === 0) continue;
    if (matched === queryTerms.length) score += 12;
    if (desc.includes(normalizedQ)) score += 6;
    scored.push({ entry, score, matched });
  }

  // Se houver resultados que casam com todos os termos (ou >=2 termos), prioriza-os naturalmente pela pontuação
  scored.sort(
    (a, b) =>
      b.matched - a.matched ||
      b.score - a.score ||
      a.entry.code.localeCompare(b.entry.code),
  );

  return scored.slice(0, limit).map((s) => s.entry);
}
