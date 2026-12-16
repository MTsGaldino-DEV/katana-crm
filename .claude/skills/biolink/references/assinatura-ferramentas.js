/*
  Ferramentas de navegador para montar a assinatura escrita à mão (references/assinatura.tsx).
  Rodar com a página /links aberta (servidor de produção local, fechado ao terminar), colando um bloco por vez
  no javascript_tool do Chrome. A saída do javascript_tool corta em ~1000 caracteres: guardar o resultado em
  window/localStorage e ler em partes.

  Fluxo:
    1. esqueleto()      -> tira o miolo das letras da própria fonte e desenha numerado por cima do nome.
    2. Screenshot/zoom  -> ver cada pedaço e montar TRACOS à mão: uma lista por descida da caneta,
                           na ordem e no sentido de quem escreve (regras no SKILL.md).
    3. percurso(TRACOS) -> desenha o percurso montado, com a largura da caneta, por cima do nome.
    4. Build, servidor de novo, quadros([0.5, 0.8, ...]) -> grade com a animação congelada em cada instante.
*/

// Mesmos números do <svg viewBox> e do <text> em assinatura.tsx.
const CFG = { texto: "Peixoto", vbW: 400, vbH: 120, x: 200, y: 90, tamanho: 112 };

const fonteDaAssinatura = () => getComputedStyle(document.querySelector("svg.signature")).fontFamily;

// 1. Esqueleto: canvas 4x, Zhang-Suen, caminhada por componente, simplificação RDP. Resultado em window.__esqueleto.
async function esqueleto({ texto, vbW, vbH, x, y, tamanho } = CFG) {
  const ff = fonteDaAssinatura();
  await document.fonts.load(`${tamanho}px ${ff}`);
  const S = 4, W = vbW * S, H = vbH * S;
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const g = c.getContext("2d");
  g.scale(S, S); g.font = `${tamanho}px ${ff}`; g.textAlign = "center"; g.textBaseline = "alphabetic";
  g.fillText(texto, x, y);
  const px = g.getImageData(0, 0, W, H).data;
  const sk = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) sk[i] = px[i * 4 + 3] > 127 ? 1 : 0;
  let mudou = true;
  while (mudou) {
    mudou = false;
    for (let passo = 0; passo < 2; passo++) {
      const apagar = [];
      for (let yy = 1; yy < H - 1; yy++) for (let xx = 1; xx < W - 1; xx++) {
        const i = yy * W + xx; if (!sk[i]) continue;
        const p2 = sk[i - W], p3 = sk[i - W + 1], p4 = sk[i + 1], p5 = sk[i + W + 1], p6 = sk[i + W], p7 = sk[i + W - 1], p8 = sk[i - 1], p9 = sk[i - W - 1];
        const B = p2 + p3 + p4 + p5 + p6 + p7 + p8 + p9; if (B < 2 || B > 6) continue;
        const q = [p2, p3, p4, p5, p6, p7, p8, p9, p2]; let A = 0;
        for (let k = 0; k < 8; k++) if (!q[k] && q[k + 1]) A++;
        if (A !== 1) continue;
        if (passo === 0 ? p2 * p4 * p6 || p4 * p6 * p8 : p2 * p4 * p8 || p2 * p6 * p8) continue;
        apagar.push(i);
      }
      if (apagar.length) { mudou = true; for (const i of apagar) sk[i] = 0; }
    }
  }
  const X = (i) => i % W, Y = (i) => (i / W) | 0;
  const viz = (i) => [-W - 1, -W, -W + 1, -1, 1, W - 1, W, W + 1].map((d) => i + d).filter((j) => sk[j]);
  // Componentes conexos do esqueleto.
  const rotulo = new Int32Array(W * H).fill(-1), comps = [];
  for (let i = 0; i < W * H; i++) {
    if (!sk[i] || rotulo[i] >= 0) continue;
    const lista = [i]; rotulo[i] = comps.length;
    for (let k = 0; k < lista.length; k++) for (const j of viz(lista[k])) if (rotulo[j] < 0) { rotulo[j] = comps.length; lista.push(j); }
    comps.push(lista);
  }
  // Caminhada por componente: segue a direção mais reta; sem saída, pula para o pixel livre mais perto
  // (mais de 6 px de distância abre um pedaço novo). Os pedaços saem sem ordem de escrita: isso é feito à mão.
  const pedacos = [];
  for (const lista of comps) {
    const visto = new Set(), pontas = lista.filter((i) => viz(i).length === 1);
    let cur = (pontas.length ? pontas : lista).reduce((a, b) => (X(a) <= X(b) ? a : b));
    let linha = [cur], dir = null; visto.add(cur);
    while (visto.size < lista.length) {
      const opcoes = viz(cur).filter((j) => !visto.has(j));
      if (opcoes.length) {
        let melhor = opcoes[0];
        if (dir) {
          let bs = -9;
          for (const j of opcoes) { const s = (X(j) - X(cur)) * dir[0] + (Y(j) - Y(cur)) * dir[1]; if (s > bs) { bs = s; melhor = j; } }
        }
        dir = [X(melhor) - X(cur), Y(melhor) - Y(cur)]; cur = melhor;
      } else {
        let perto = null, pd = Infinity;
        for (const j of lista) if (!visto.has(j)) { const d = (X(j) - X(cur)) ** 2 + (Y(j) - Y(cur)) ** 2; if (d < pd) { pd = d; perto = j; } }
        if (Math.sqrt(pd) > 6) { pedacos.push(linha); linha = []; }
        cur = perto; dir = null;
      }
      visto.add(cur); linha.push(cur);
    }
    pedacos.push(linha);
  }
  const rdp = (P, eps) => {
    if (P.length < 3) return P;
    const a = P[0], b = P[P.length - 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-9;
    let mi = 0, md = 0;
    for (let k = 1; k < P.length - 1; k++) {
      const d = Math.abs((b[0] - a[0]) * (a[1] - P[k][1]) - (a[0] - P[k][0]) * (b[1] - a[1])) / L;
      if (d > md) { md = d; mi = k; }
    }
    return md > eps ? [...rdp(P.slice(0, mi + 1), eps).slice(0, -1), ...rdp(P.slice(mi), eps)] : [a, b];
  };
  const r = (n) => Math.round(n * 10) / 10;
  window.__esqueleto = pedacos.filter((l) => l.length > 8).map((l) => rdp(l.map((i) => [X(i) / S, Y(i) / S]), 0.5).flat().map(r));
  desenhar(window.__esqueleto, { numerar: true });
  return window.__esqueleto.length;
}

// Sobrepõe linhas numeradas ao nome, ampliado 5x. largura > 0 desenha também a faixa que a caneta cobre.
function desenhar(linhas, { numerar = false, largura = 0 } = {}, { texto, vbW, vbH, x, y, tamanho } = CFG) {
  document.getElementById("dbg-assinatura")?.remove();
  const ov = document.createElement("div");
  ov.id = "dbg-assinatura";
  ov.style.cssText = "position:fixed;inset:0;background:#fff;z-index:99999;overflow:auto";
  const ff = fonteDaAssinatura().replace(/"/g, "'");
  let grade = "";
  for (let gx = 0; gx <= vbW; gx += 10) grade += `<line x1="${gx}" y1="0" x2="${gx}" y2="${vbH}" stroke="${gx % 50 ? "#eee" : "#bbb"}" stroke-width=".3"/>${gx % 50 ? "" : `<text x="${gx + .5}" y="4" font-size="3" fill="#888">${gx}</text>`}`;
  for (let gy = 0; gy <= vbH; gy += 10) grade += `<line x1="0" y1="${gy}" x2="${vbW}" y2="${gy}" stroke="${gy % 50 ? "#eee" : "#bbb"}" stroke-width=".3"/><text x=".5" y="${gy - .5}" font-size="3" fill="#888">${gy}</text>`;
  const faixa = largura
    ? `<g fill="none" stroke="#f00" stroke-opacity=".12" stroke-width="${largura}" stroke-linecap="round" stroke-linejoin="round">${linhas.map((p) => `<path d="M${p.join(" ")}"/>`).join("")}</g>`
    : "";
  const tracos = linhas.map((p, i) => {
    const cor = `hsl(${(i * 67) % 360} 85% 40%)`;
    return `<path d="M${p.join(" ")}" fill="none" stroke="${cor}" stroke-width=".8"/><circle cx="${p[0]}" cy="${p[1]}" r="1.1" fill="${cor}"/>` +
      (numerar || largura ? `<text x="${p[0] + 1.5}" y="${p[1] - 1.5}" font-size="4" fill="${cor}">${i}</text>` : "");
  }).join("");
  ov.innerHTML = `<svg viewBox="0 0 ${vbW} ${vbH}" style="width:${vbW * 5}px;height:${vbH * 5}px;display:block">${grade}<text x="${x}" y="${y}" text-anchor="middle" font-size="${tamanho}" style="font-family:${ff}" fill-opacity=".15">${texto}</text>${faixa}${tracos}</svg>`;
  document.body.appendChild(ov);
}

// 3. Percurso montado: TRACOS do componente, com a largura da caneta (14 no Peixoto).
const percurso = (TRACOS, largura = 14) => desenhar(TRACOS, { largura });

// 4. Quadros: copia a assinatura real e congela cada cópia num instante (segundos desde a abertura).
async function quadros(tempos = [0.5, 0.8, 1, 1.3, 1.6, 1.9, 2.1, 2.4, 2.7, 2.9, 3.1, 4]) {
  const src = document.querySelector("svg.signature");
  const ov = document.createElement("div");
  ov.style.cssText = "position:fixed;inset:0;background:#141414;z-index:99999;display:grid;grid-template-columns:1fr 1fr 1fr;gap:4px;padding:4px";
  document.body.appendChild(ov);
  tempos.forEach((t, i) => {
    const c = src.cloneNode(true);
    c.style.width = "100%";
    c.querySelector("mask").id = "q" + i;
    c.querySelector("g[mask]").setAttribute("mask", `url(#q${i})`);
    const w = document.createElement("div");
    w.style.cssText = "color:#888;font:12px sans-serif";
    w.textContent = t + "s";
    w.appendChild(c);
    ov.appendChild(w);
  });
  await new Promise((r) => requestAnimationFrame(r));
  [...ov.children].forEach((w, i) =>
    w.querySelector("svg").getAnimations({ subtree: true }).forEach((a) => { a.pause(); a.currentTime = tempos[i] * 1000; }),
  );
  // Fim da caneta, para escolher os instantes.
  return Math.max(...[...src.querySelectorAll(".pena path")].map((p) => parseFloat(p.style.animationDelay) + parseFloat(p.style.animationDuration)));
}
