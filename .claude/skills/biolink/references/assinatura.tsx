/*
  "Peixoto" escrito à mão na abertura. A caneta é uma máscara: traços grossos que seguem o miolo das letras da
  Yesteryear (viewBox 0 0 400 120, texto em x=200, y=90, 112px) e revelam a tinta por onde passam.
  Cada traço é uma descida da caneta, na ordem e no sentido de quem escreve: P (haste e barriga), e-i-x de uma
  vez, o corte do x, o-t-o até o rabisco final, depois o corte do t e o pingo do i. Onde a caneta volta por cima
  da tinta (alto do t, fecho dos "o"), o traço é cortado e a volta conta como caneta no ar, mais rápida.
  Trocou fonte, tamanho ou posição do texto: os pontos precisam ser refeitos.

  Modelo da skill biolink: este é o "Peixoto" da Barbearia Peixoto (fonte Yesteryear). Para outro nome, trocar
  NOME, ajustar viewBox/x/y/fontSize para o nome caber e refazer TRACOS com references/assinatura-ferramentas.js.
  A fonte vem pela className (classe do next/font ou utilitário do Tailwind).
*/

const NOME = "Peixoto";

const TRACOS: number[][] = [
  // P: haste descendo, laço embaixo, volta subindo
  [102, 4.8, 104.8, 12.3, 106, 18.8, 105.8, 21.3, 102.8, 26, 99.5, 36.8, 91.3, 50, 81.5, 53, 80.3, 54.5, 67.3, 73.8,
   62, 85.8, 61.5, 89.5, 62.3, 92.5, 63.3, 93.5, 67.5, 95, 70.5, 94, 74, 90.5, 80, 81.5, 89.8, 61.8, 92, 49.3],
  // P: barriga
  [104.8, 23, 107, 22, 116, 19.5, 124.8, 14.3, 132.3, 11.8, 137.8, 13, 139.5, 14.8, 141.3, 20.8, 141, 24.5,
   138.3, 31.5, 134, 37.8, 128.8, 43.5, 122.3, 49, 114.5, 53.8, 107.5, 52],
  // e: travessão, laço, saída subindo a haste do i
  [133, 78.5, 138.8, 78, 146.5, 73.3, 150.8, 68.8, 151.8, 66.3, 150.5, 61.5, 149.3, 60.3, 145.8, 60, 142.5, 60.8,
   136.8, 65.8, 132.8, 71.8, 129.8, 80.5, 130.8, 85.3, 133, 89.8, 137, 90.3, 144.5, 89, 152, 85.5, 159.5, 79.8,
   164, 78.8, 168, 72, 171.8, 65],
  // i descendo, ligação e primeira perna do x até a entrada do o
  [166, 80.5, 166, 85, 168, 88.5, 173.5, 87.3, 184.8, 78.5, 191.3, 71.8, 196.3, 64.8, 201.8, 62.3, 204, 65, 206, 77,
   206.8, 78, 208, 85.5, 210.8, 89.3, 218, 88.3, 226, 82.3],
  // corte do x
  [226.5, 60, 224.8, 60, 213.3, 69.8, 209, 71, 206.3, 74, 202.5, 80.5, 198.5, 82, 187, 91.3],
  // o (anti-horário a partir de baixo)
  [226, 82.3, 229.5, 81.3, 233.5, 81.3, 235.5, 87.3, 236.8, 88.8, 242, 88.5, 245.3, 87, 250.8, 81.8, 253.3, 78.3,
   253.8, 74.8, 255.3, 72, 255.3, 66.5, 253, 62, 249.3, 60.5, 245.8, 61.5, 240.3, 66.5, 238.8, 68.3, 234.5, 76.3,
   233.5, 81.3],
  // saída do o e haste do t subindo
  [253.3, 78.5, 256, 81.3, 261.5, 80.8, 267.8, 78.8, 271.5, 81.5, 273.3, 81.3, 274.8, 73.5, 280.5, 57.3, 281.3, 52.8,
   282.8, 51.5, 284.3, 47.5, 286, 46.3, 287, 41.3, 290.5, 34.8, 299.8, 26.3],
  // pé do t e o final
  [273.3, 81.3, 274.8, 87, 275.8, 88, 277, 88, 282.3, 86.5, 288, 82, 292.3, 80.8, 295.8, 81.3, 298, 87.8, 299.5, 89,
   305.5, 88.3, 308, 86.8, 313, 82, 315.5, 78.5, 316, 75, 317.5, 72.3, 317.5, 66.3, 313, 61, 310.3, 60.5, 306.8, 62.5,
   303.5, 65.5, 300.5, 69.3, 297, 76, 295.8, 81.3],
  // rabisco final
  [313, 82, 315.8, 78.8, 318.3, 81.3, 322.5, 81, 327.5, 79.3, 332, 76],
  // corte do t
  [270.3, 50.8, 273.5, 49.5, 278, 49.5, 282, 50.5, 286.3, 47.5, 289, 49.3, 297.8, 49.3, 303, 47],
  // pingo do i
  [180.6, 45.6, 181.8, 43],
];

const INICIO = 0.3; // s
const VELOCIDADE = 420; // unidades do viewBox por segundo, caneta no papel
const NO_AR = 2; // caneta no ar anda esse tanto mais rápido
const LEVANTA = 0.05; // s mínimos de cada levantada

const comprimento = (p: number[]) => {
  let s = 0;
  for (let i = 2; i < p.length; i += 2) s += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]);
  return s;
};

let relogio = INICIO;
const tracos = TRACOS.map((p, i) => {
  if (i) {
    const a = TRACOS[i - 1];
    relogio += LEVANTA + Math.hypot(p[0] - a[a.length - 2], p[1] - a[a.length - 1]) / (VELOCIDADE * NO_AR);
  }
  const dur = Math.max(comprimento(p) / VELOCIDADE, 0.08);
  // A haste do P é mais grossa que o resto: caneta mais larga nos dois traços dele.
  const t = { d: "M" + p.join(" "), delay: relogio, dur, largura: i < 2 ? 18 : 14 };
  relogio += dur;
  return t;
});
/** Quando a caneta termina: a tinta inteira entra por cima para cobrir qualquer fresta da máscara. */
const FIM_DA_ASSINATURA = relogio;

export function Assinatura({ className = "" }: { className?: string }) {
  const texto = (
    <text x="200" y="90" textAnchor="middle" fontSize="112">
      {NOME}
    </text>
  );
  return (
    <svg aria-hidden="true" viewBox="0 0 400 120" className={`signature overflow-visible ${className}`}>
      <defs>
        <mask id="tinta-peixoto" maskUnits="userSpaceOnUse" x="0" y="0" width="400" height="120">
          <g className="pena" fill="none" stroke="#fff" strokeLinecap="round" strokeLinejoin="round">
            {tracos.map((t) => (
              <path
                key={t.d}
                d={t.d}
                pathLength={1}
                strokeWidth={t.largura}
                style={{ animationDelay: `${t.delay.toFixed(2)}s`, animationDuration: `${t.dur.toFixed(2)}s` }}
              />
            ))}
          </g>
        </mask>
      </defs>
      <g mask="url(#tinta-peixoto)">{texto}</g>
      <g className="tinta-final" style={{ animationDelay: `${FIM_DA_ASSINATURA.toFixed(2)}s` }}>
        {texto}
      </g>
    </svg>
  );
}
