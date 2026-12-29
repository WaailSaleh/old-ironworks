import { readFileSync, readdirSync } from "node:fs";
import { expandLevel } from "../src/authoring.js";
export const written = (name) => JSON.parse(readFileSync(new URL(`../data/${name}.json`, import.meta.url), "utf8")); // as it is in the file
export const read = (name) => (/^(levels|scenes)\//.test(name) ? expandLevel(written(name), written("shared")) : written(name)); // as the game reads it
export const list = (folder) => readdirSync(new URL(`../data/${folder}/`, import.meta.url)).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5));

// A made-up second material and its level, built only from data, to prove the code isn't tied to the first one.
export function secondMaterial(level) {
  const objects = ["sand pile", "kiln", "cracked window"], powers = ["block", "shape", "break"], tests = ["strike", "heat", "look"];
  const material = { schema_version: 1, id: "testglass", name: "Testglass", layers: objects.map((study_object, i) => ({ id: `testglass.${i + 1}`, title: `Layer ${i + 1}`, study_object, power: powers[i], facts: tests.map((test, j) => ({ id: `testglass.${i + 1}.${j}`, test, observe: "Something happens.", text: "A made-up fact.", source: "https://example.com/", source_name: "Example", approved: true, questions: [1, 2].map((n) => ({ id: `testglass.${i + 1}.${j}.q${n}`, prompt: `Question ${n}?`, options: ["Right", "Wrong a", "Wrong b", "Wrong c"], answer: 0, why: "Because." })) })) })) };
  const legend = Object.fromEntries(Object.entries(level.legend).map(([k, v]) => [k, { ore: objects[0], forge: objects[1], beam: objects[2] }[v] ?? v]));
  const map = structuredClone(read("map")); for (const p of map.places) { if (p.level) p.level = "testglass_01"; delete p.leads_to; } // one level, so nowhere to walk on to
  return { material, map, level: { ...structuredClone(level), id: "testglass_01", title: "A made-up level", intro: "Study testglass.", material: "testglass", legend, goals: level.goals.map((g) => ({ ...g, text: `Goal: ${g.until}` })), lines: {} } };
}
