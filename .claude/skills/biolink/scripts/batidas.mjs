// Acha os golpes e o BPM de uma música, para cortar o vídeo em cima deles. Só precisa de node e ffmpeg.
// Uso: node batidas.mjs musica.m4a [fps]
import { spawnSync } from "node:child_process";

const [arquivo, fpsArg] = process.argv.slice(2);
if (!arquivo) {
  console.error("Uso: node batidas.mjs musica.m4a [fps]");
  process.exit(1);
}
const fps = Number(fpsArg) || 30;
const SR = 22050;
const ff = spawnSync("ffmpeg", ["-v", "error", "-i", arquivo, "-ac", "1", "-ar", String(SR), "-f", "s16le", "-"], {
  maxBuffer: 1 << 28,
});
if (ff.status !== 0) {
  console.error(String(ff.stderr || ff.error));
  process.exit(1);
}
const n = ff.stdout.length >> 1;

// Pico do sinal a cada 5 ms; golpe é o pico que salta sobre os 60 ms anteriores.
const passo = Math.round(SR * 0.005);
const env = [];
for (let i = 0; i + passo <= n; i += passo) {
  let p = 0;
  for (let j = i; j < i + passo; j++) p = Math.max(p, Math.abs(ff.stdout.readInt16LE(j * 2)) / 32768);
  env.push(p);
}
const maximo = Math.max(...env);
const golpes = [];
for (let i = 1; i < env.length; i++) {
  const antes = Math.max(...env.slice(Math.max(0, i - 12), i));
  const depois = Math.max(...env.slice(i, i + 4));
  const t = (i * passo) / SR;
  if (depois > maximo * 0.55 && depois > antes * 1.35 && t - (golpes.at(-1)?.t ?? -1) > 0.15) golpes.push({ t, forca: depois / maximo });
}

// BPM: período (70 a 180) cuja grade, ancorada no primeiro golpe, passa mais perto de todos os golpes.
let melhor = { erro: Infinity };
for (let bpm = 70; golpes.length > 2 && bpm <= 180; bpm += 0.25) {
  const T = 60 / bpm;
  const erro = golpes.reduce((s, g) => s + Math.abs((g.t - golpes[0].t) / T - Math.round((g.t - golpes[0].t) / T)), 0) / golpes.length;
  if (erro < melhor.erro) melhor = { erro, bpm, T };
}

const quadro = (t) => (Math.round(t * fps) / fps).toFixed(3);
console.log(`duração ${(n / SR).toFixed(2)} s`);
console.log("golpes (s, quadro mais próximo, força):");
for (const g of golpes) console.log(`  ${g.t.toFixed(3)}  ${quadro(g.t)}  ${g.forca.toFixed(2)}`);
if (melhor.bpm) {
  console.log(`bpm ${melhor.bpm} (erro médio ${(melhor.erro * 100).toFixed(0)}% de um tempo; acima de 15%, confie só nos golpes)`);
  const grade = [];
  for (let t = golpes[0].t; t < n / SR; t += melhor.T) grade.push(quadro(t));
  console.log(`tempos: ${grade.join(" ")}`);
}
