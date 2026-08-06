export type ImpostorThemeDefinition = {
  id: string;
  title: string;
  description: string;
  pool: string[];
};

export const IMPOSTOR_THEMES: ImpostorThemeDefinition[] = [
  {
    id: "atacantes-brasileiros",
    title: "Maiores atacantes brasileiros",
    description: "Craques que balançaram as redes com a amarelinha ou no Brasil.",
    pool: [
      "Pelé",
      "Ronaldo Nazário",
      "Romário",
      "Garrincha",
      "Neymar",
      "Jairzinho",
      "Roberto Dinamite",
      "Careca",
      "Zizinho",
      "Ademir de Menezes",
      "Vavá",
      "Leônidas da Silva",
      "Reinaldo",
      "Tostão",
      "Bebeto",
    ],
  },
  {
    id: "lendas-champions",
    title: "Lendas da Champions League",
    description: "Ícones que marcaram a maior competição de clubes do mundo.",
    pool: [
      "Cristiano Ronaldo",
      "Lionel Messi",
      "Paolo Maldini",
      "Zinedine Zidane",
      "Andrés Iniesta",
      "Xavi Hernández",
      "Karim Benzema",
      "Toni Kroos",
      "Luka Modrić",
      "Clarence Seedorf",
      "Gianluigi Buffon",
      "Iker Casillas",
      "Raúl González",
      "Alfredo Di Stéfano",
      "Paco Gento",
    ],
  },
  {
    id: "craques-argentinos",
    title: "Craques argentinos históricos",
    description: "Da albiceleste às ligas do mundo — genialidade portenha e pampas.",
    pool: [
      "Lionel Messi",
      "Diego Maradona",
      "Alfredo Di Stéfano",
      "Mario Kempes",
      "Daniel Passarella",
      "Gabriel Batistuta",
      "Juan Román Riquelme",
      "Omar Sívori",
      "Javier Zanetti",
      "Fernando Redondo",
      "Ubaldo Fillol",
      "José Manuel Moreno",
      "Adolfo Pedernera",
      "Ángel Di María",
      "Sergio Agüero",
    ],
  },
  {
    id: "idolos-brasileirao",
    title: "Ídolos do Brasileirão",
    description: "Lendas que fizeram história nos gramados do futebol nacional.",
    pool: [
      "Zico",
      "Roberto Dinamite",
      "Rogério Ceni",
      "Dadá Maravilha",
      "Fred",
      "Romário",
      "Marcos",
      "Marcelinho Carioca",
      "Edmundo",
      "Petkovic",
      "Túlio Maravilha",
      "Reinaldo",
      "D'Alessandro",
      "Cássio",
      "Dudu",
    ],
  },
  {
    id: "meias-europeus",
    title: "Melhores meias europeus",
    description: "Maestros que ditavam o ritmo nos campos do Velho Continente.",
    pool: [
      "Zinedine Zidane",
      "Andrés Iniesta",
      "Xavi Hernández",
      "Luka Modrić",
      "Michel Platini",
      "Johan Cruyff",
      "Lothar Matthäus",
      "Andrea Pirlo",
      "Kevin De Bruyne",
      "Toni Kroos",
      "Bobby Charlton",
      "Gianni Rivera",
      "Paul Scholes",
      "Clarence Seedorf",
      "Gheorghe Hagi",
    ],
  },
  {
    id: "goleiros-historicos",
    title: "Goleiros históricos",
    description: "Muralhas lendárias que salvaram seus times por décadas.",
    pool: [
      "Lev Yashin",
      "Gordon Banks",
      "Dino Zoff",
      "Sepp Maier",
      "Ricardo Zamora",
      "František Plánička",
      "Peter Shilton",
      "Gianluigi Buffon",
      "Iker Casillas",
      "Manuel Neuer",
      "Peter Schmeichel",
      "Oliver Kahn",
      "Edwin van der Sar",
      "Petr Čech",
      "Rogério Ceni",
    ],
  },
  {
    id: "fenomenos-copa",
    title: "Fenômenos da Copa do Mundo",
    description: "Estrelas que brilharam (ou apagaram) no maior palco do futebol.",
    pool: [
      "Pelé",
      "Diego Maradona",
      "Lionel Messi",
      "Ronaldo Nazário",
      "Kylian Mbappé",
      "Miroslav Klose",
      "Zinedine Zidane",
      "Garrincha",
      "Franz Beckenbauer",
      "Cafu",
      "Lothar Matthäus",
      "Johan Cruyff",
      "Rivaldo",
      "Just Fontaine",
      "Paolo Rossi",
    ],
  },
  {
    id: "lendas-futebol-ingles",
    title: "Lendas do futebol inglês",
    description: "Ícones da Premier League e da história da Inglaterra.",
    pool: [
      "Bobby Charlton",
      "Bobby Moore",
      "Jimmy Greaves",
      "Alan Shearer",
      "Wayne Rooney",
      "Steven Gerrard",
      "Frank Lampard",
      "Sir Stanley Matthews",
      "Gordon Banks",
      "Paul Gascoigne",
      "Gary Lineker",
      "Rio Ferdinand",
      "Ashley Cole",
      "Kevin Keegan",
      "Sir Tom Finney",
    ],
  },
];

export function getImpostorTheme(id: string): ImpostorThemeDefinition | undefined {
  return IMPOSTOR_THEMES.find((theme) => theme.id === id);
}

export function listImpostorThemes() {
  return IMPOSTOR_THEMES.map(({ id, title, description }) => ({
    id,
    title,
    description,
  }));
}

export function pickRandomImpostorTheme(): ImpostorThemeDefinition {
  return IMPOSTOR_THEMES[Math.floor(Math.random() * IMPOSTOR_THEMES.length)];
}

export function pickRandomImpostorThemes(count: number): ImpostorThemeDefinition[] {
  if (count > IMPOSTOR_THEMES.length) {
    throw new Error(
      `São necessários ${count} temas distintos, mas só existem ${IMPOSTOR_THEMES.length}`
    );
  }
  return shuffleArray([...IMPOSTOR_THEMES]).slice(0, count);
}

export function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export const ALL_IMPOSTOR_PLAYERS = [
  ...new Set(
    IMPOSTOR_THEMES.flatMap((theme) => [
      ...theme.pool,
    ])
  ),
];

export function buildRoundCardOptions(
  pool: string[],
  seededNames: string[],
  globalPool: string[] = []
): string[] {
  const availableCorrect = pool.filter((name) => !seededNames.includes(name));
  
  // Randomly pick exactly 1 correct answer from the pool (excluding the seeded ones)
  const correctCard = availableCorrect[Math.floor(Math.random() * availableCorrect.length)];

  if (globalPool.length === 0) {
    // Fallback if no global pool is provided
    const available = shuffleArray(availableCorrect.filter(c => c !== correctCard));
    return shuffleArray([correctCard, ...available.slice(0, 2)]);
  }

  // Get random wrong cards from the global pool
  const availableWrong = globalPool.filter(
    (name) => !pool.includes(name) && !seededNames.includes(name)
  );
  
  const wrongCards = shuffleArray(availableWrong).slice(0, 2);

  // Return the 3 cards shuffled so the correct one is not always first
  return shuffleArray([correctCard, ...wrongCards]);
}
