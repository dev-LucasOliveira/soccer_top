import fs from "fs";
import path from "path";

const playersFile = path.join(__dirname, "players.json");
const players = JSON.parse(fs.readFileSync(playersFile, "utf8"));

const newPlayers = [
  { name: "Carlos Valderrama", primaryPosition: "Meia", nationality: "COL", teams: [], careerStart: 1981, careerEnd: 2002, curatedLists: [] },
  { name: "Nicolás Otamendi", primaryPosition: "Defensor", nationality: "ARG", teams: [], careerStart: 2007, careerEnd: 2024, curatedLists: [] },
  { name: "Emiliano Martínez", primaryPosition: "Goleiro", nationality: "ARG", teams: [], careerStart: 2012, careerEnd: 2024, curatedLists: [] },
  { name: "Marcos Rojo", primaryPosition: "Defensor", nationality: "ARG", teams: [], careerStart: 2008, careerEnd: 2024, curatedLists: [] },
  { name: "Fabinho", primaryPosition: "Meia", nationality: "BRA", teams: [], careerStart: 2012, careerEnd: 2024, curatedLists: [] },
  { name: "Richarlison", primaryPosition: "Atacante", nationality: "BRA", teams: [], careerStart: 2015, careerEnd: 2024, curatedLists: [] },
  { name: "Jordan Pickford", primaryPosition: "Goleiro", nationality: "ENG", teams: [], careerStart: 2011, careerEnd: 2024, curatedLists: [] },
  { name: "Unai Simón", primaryPosition: "Goleiro", nationality: "ESP", teams: [], careerStart: 2016, careerEnd: 2024, curatedLists: [] },
  { name: "Kepa Arrizabalaga", primaryPosition: "Goleiro", nationality: "ESP", teams: [], careerStart: 2012, careerEnd: 2024, curatedLists: [] },
  { name: "Aaron Ramsdale", primaryPosition: "Goleiro", nationality: "ENG", teams: [], careerStart: 2016, careerEnd: 2024, curatedLists: [] },
  { name: "Chicharito Hernández", primaryPosition: "Atacante", nationality: "MEX", teams: [], careerStart: 2006, careerEnd: 2024, curatedLists: [] },
  { name: "André Gomes", primaryPosition: "Meia", nationality: "POR", teams: [], careerStart: 2012, careerEnd: 2024, curatedLists: [] },
  { name: "Luka Jović", primaryPosition: "Atacante", nationality: "SRB", teams: [], careerStart: 2014, careerEnd: 2024, curatedLists: [] },
  { name: "Mariano Díaz", primaryPosition: "Atacante", nationality: "DOM", teams: [], careerStart: 2011, careerEnd: 2024, curatedLists: [] },
  { name: "Jonathan Woodgate", primaryPosition: "Defensor", nationality: "ENG", teams: [], careerStart: 1998, careerEnd: 2016, curatedLists: [] },
  { name: "Antony", primaryPosition: "Atacante", nationality: "BRA", teams: [], careerStart: 2018, careerEnd: 2024, curatedLists: [] },
  { name: "Harry Maguire", primaryPosition: "Defensor", nationality: "ENG", teams: [], careerStart: 2011, careerEnd: 2024, curatedLists: [] },
  { name: "Juan", primaryPosition: "Defensor", nationality: "BRA", teams: [], careerStart: 1996, careerEnd: 2019, curatedLists: [] },
  { name: "Dunga", primaryPosition: "Meia", nationality: "BRA", teams: [], careerStart: 1980, careerEnd: 2000, curatedLists: [] },
  { name: "José Mourinho", primaryPosition: "Meia", nationality: "POR", teams: [], careerStart: 1980, careerEnd: 1987, curatedLists: [] },
  { name: "Jürgen Klopp", primaryPosition: "Defensor", nationality: "GER", teams: [], careerStart: 1987, careerEnd: 2001, curatedLists: [] },
  { name: "Thomas Tuchel", primaryPosition: "Defensor", nationality: "GER", teams: [], careerStart: 1992, careerEnd: 1998, curatedLists: [] },
  { name: "Jorge Sampaoli", primaryPosition: "Meia", nationality: "ARG", teams: [], careerStart: 1977, careerEnd: 1979, curatedLists: [] },
  { name: "Julian Nagelsmann", primaryPosition: "Defensor", nationality: "GER", teams: [], careerStart: 2006, careerEnd: 2008, curatedLists: [] },
  { name: "Maurizio Sarri", primaryPosition: "Defensor", nationality: "ITA", teams: [], careerStart: 1973, careerEnd: 1990, curatedLists: [] },
  { name: "André Villas-Boas", primaryPosition: "Meia", nationality: "POR", teams: [], careerStart: 0, careerEnd: 0, curatedLists: [] },
  { name: "Arsène Wenger", primaryPosition: "Defensor", nationality: "FRA", teams: [], careerStart: 1969, careerEnd: 1981, curatedLists: [] },
  { name: "Asamoah Gyan", primaryPosition: "Atacante", nationality: "GHA", teams: [], careerStart: 2003, careerEnd: 2021, curatedLists: [] },
];

for (const p of newPlayers) {
  if (!players.find((existing: any) => existing.name === p.name)) {
    players.push(p);
  }
}

fs.writeFileSync(playersFile, JSON.stringify(players, null, 2), "utf8");
console.log("Adicionados " + newPlayers.length + " jogadores ao players.json");
