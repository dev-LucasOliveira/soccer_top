import { IMPOSTOR_THEMES } from "../../lib/impostor-themes";
import players from "./players.json";

const playerNames = new Set(players.map((player: { name: string }) => player.name));

for (const theme of IMPOSTOR_THEMES) {
  const names = [
    ...theme.pool,
    ...(theme.decoyPool || []),
  ];
  const missing = names.filter((name) => !playerNames.has(name));
  if (missing.length > 0) {
    console.error(
      `Tema "${theme.id}" referencia jogadores ausentes: ${missing.join(", ")}`
    );
  }
}

console.log(`Validados ${IMPOSTOR_THEMES.length} temas do modo impostor.`);
