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
  {
    id: "xerifes-zaga",
    title: "Xerifes da Zaga",
    description: "Os zagueiros mais temidos e respeitados da história.",
    pool: [
      "Franz Beckenbauer",
      "Paolo Maldini",
      "Franco Baresi",
      "Bobby Moore",
      "Gaetano Scirea",
      "Daniel Passarella",
      "Elias Figueroa",
      "Fabio Cannavaro",
      "Sergio Ramos",
      "Carles Puyol",
      "Alessandro Nesta",
      "Ronald Koeman",
      "Lúcio",
      "John Terry",
      "Virgil van Dijk",
    ],
  },
  {
    id: "cobradores-falta",
    title: "Maiores Cobradores de Falta da História",
    description: "Especialistas lendários em bolas paradas.",
    pool: [
      "Marcelinho Carioca",
      "Juninho Pernambucano",
      "Roberto Dinamite",
      "Jairzinho",
      "Lionel Messi",
      "Pelé",
      "Marcos Assunção",
      "Zico",
      "Ronaldinho Gaúcho",
      "Víctor Legrotaglie",
      "David Beckham",
      "Cristiano Ronaldo",
      "Diego Maradona",
      "Rogério Ceni",
      "Ronald Koeman",
    ],
  },
  {
    id: "idolos-barcelona",
    title: "Os Maiores Ídolos da História do Barça",
    description: "Lendas que marcaram época com a camisa blaugrana.",
    pool: [
      "Lionel Messi",
      "Johan Cruyff",
      "Andrés Iniesta",
      "Xavi Hernández",
      "Ronaldinho Gaúcho",
      "Carles Puyol",
      "Sergio Busquets",
      "László Kubala",
      "Ronald Koeman",
      "Rivaldo",
      "Luis Suárez",
      "Gerard Piqué",
      "César Rodríguez",
      "Pep Guardiola",
      "Paulino Alcántara",
    ],
  },
  {
    id: "lendas-real-madrid",
    title: "Lendas do Real Madrid",
    description: "Os maiores ícones da história do clube merengue.",
    pool: [
      "Alfredo Di Stéfano",
      "Cristiano Ronaldo",
      "Paco Gento",
      "Ferenc Puskás",
      "Zinedine Zidane",
      "Raúl González",
      "Iker Casillas",
      "Sergio Ramos",
      "Luka Modrić",
      "Karim Benzema",
      "Marcelo",
      "Roberto Carlos",
      "Fernando Hierro",
      "Emilio Butragueño",
      "Toni Kroos",
    ],
  },
  {
    id: "idolos-man-united",
    title: "Os 15 Maiores Ícones do Manchester United",
    description: "Lendas inesquecíveis dos Red Devils.",
    pool: [
      "Bobby Charlton",
      "Ryan Giggs",
      "George Best",
      "Wayne Rooney",
      "Eric Cantona",
      "Roy Keane",
      "Paul Scholes",
      "Cristiano Ronaldo",
      "Denis Law",
      "Bryan Robson",
      "Peter Schmeichel",
      "David Beckham",
      "Rio Ferdinand",
      "Denis Irwin",
      "Ole Gunnar Solskjaer",
    ],
  },
  {
    id: "lendas-milan",
    title: "Lendas do AC Milan",
    description: "Ícones que formaram a base de uma das maiores equipes do mundo.",
    pool: [
      "Paolo Maldini",
      "Franco Baresi",
      "Alessandro Nesta",
      "Mauro Tassotti",
      "Alessandro Costacurta",
      "Gianni Rivera",
      "Kaká",
      "Andrea Pirlo",
      "Clarence Seedorf",
      "Gennaro Gattuso",
      "Nils Liedholm",
      "Marco van Basten",
      "Gunnar Nordahl",
      "Andriy Shevchenko",
      "Filippo Inzaghi",
    ],
  },
  {
    id: "artilheiros-champions",
    title: "Maiores Artilheiros da Champions",
    description: "Os maiores goleadores da história da Liga dos Campeões.",
    pool: [
      "Cristiano Ronaldo",
      "Lionel Messi",
      "Robert Lewandowski",
      "Karim Benzema",
      "Raúl González",
      "Ruud van Nistelrooy",
      "Thomas Müller",
      "Thierry Henry",
      "Kylian Mbappé",
      "Mohamed Salah",
      "Andriy Shevchenko",
      "Filippo Inzaghi",
      "Eusébio",
      "Zlatan Ibrahimović",
      "Alessandro Del Piero",
    ],
  },
  {
    id: "laterais-brasileiros",
    title: "Laterais Brasileiros Históricos",
    description: "A tradição do Brasil no apoio ao ataque pelas pontas.",
    pool: [
      "Djalma Santos",
      "Cafu",
      "Carlos Alberto Torres",
      "Leandro",
      "Nelinho",
      "Jorginho",
      "Dani Alves",
      "Zé Maria",
      "Nilton Santos",
      "Júnior",
      "Roberto Carlos",
      "Branco",
      "Marcelo",
      "Wladimir",
      "Filipe Luís",
    ],
  },
  {
    id: "campeoes-2002",
    title: "Os Campeões de 2002",
    description: "A icônica Família Scolari do pentacampeonato.",
    pool: [
      "Marcos",
      "Cafu",
      "Lúcio",
      "Roque Júnior",
      "Edmílson",
      "Roberto Carlos",
      "Gilberto Silva",
      "Kléberson",
      "Ronaldinho Gaúcho",
      "Rivaldo",
      "Ronaldo Nazário",
      "Kaká",
      "Dida",
      "Rogério Ceni",
      "Denílson",
    ],
  },
  {
    id: "tecnicos-jogadores",
    title: "Grandes Jogadores que Viraram Técnicos",
    description: "Ídolos que brilharam nos gramados e depois na beira do campo.",
    pool: [
      "Zagallo",
      "Johan Cruyff",
      "Zinedine Zidane",
      "Pep Guardiola",
      "Carlo Ancelotti",
      "Diego Maradona",
      "Franz Beckenbauer",
      "Didier Deschamps",
      "Xavi Hernández",
      "Antonio Conte",
      "Diego Simeone",
      "Frank Rijkaard",
      "Kenny Dalglish",
      "Luis Enrique",
      "Roberto Mancini",
    ],
  },
  {
    id: "cobradores-penalti",
    title: "Os Maiores Batedores de Pênalti",
    description: "Aqueles que não tremiam na marca da cal.",
    pool: [
      "Cristiano Ronaldo",
      "Ronald Koeman",
      "Lionel Messi",
      "Romário",
      "Roberto Baggio",
      "Harry Kane",
      "Robert Lewandowski",
      "Neymar",
      "Francesco Totti",
      "Zlatan Ibrahimović",
      "Hulk",
      "Alessandro Del Piero",
      "Alan Shearer",
      "Ronaldinho Gaúcho",
      "Frank Lampard",
    ],
  },
  {
    id: "multicampeoes-copa",
    title: "Os Multicampeões de Copa do Mundo",
    description: "Os pouquíssimos bicampeões (e o único tri) da história dos mundiais.",
    pool: [
      "Pelé",
      "Zagallo",
      "Garrincha",
      "Didi",
      "Vavá",
      "Gilmar",
      "Nilton Santos",
      "Djalma Santos",
      "Mauro Ramos",
      "Zito",
      "Giuseppe Meazza",
      "Giovanni Ferrari",
      "Cafu",
      "Ronaldo Nazário",
      "Daniel Passarella",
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
