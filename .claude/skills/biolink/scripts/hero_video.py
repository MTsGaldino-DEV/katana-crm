"""Monta o vídeo do hero no EffectCraft a partir de um JSON e gera o pôster.

Uso: python hero_video.py config.json
Caminhos do config são relativos à pasta dele. Exemplo em references/hero.example.json.
CLI do EffectCraft: variável EFFECTCRAFT_CLI (padrão abaixo).
"""
import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path

CLI = os.environ.get(
    "EFFECTCRAFT_CLI",
    "C:/Engenharia Reversa/effectcraft/target/release/effectcraft-cli.exe",
)

# Grade escura e quente usada no projeto original. Trocar pela paleta da marca no config ("grade").
GRADE = {
    "Exposure": {"master/exposure": -1.55, "master/gamma": 0.9},
    "Hue/Saturation": {"saturation": -55},
    "Photo Filter": {"density": 30},
    "Brightness & Contrast": {"contrast": 30},
    "Vignette": {"amount": 100},
}


def run(*args):
    return subprocess.run(
        [str(a) for a in args], check=True, capture_output=True, text=True, encoding="utf-8"
    ).stdout


def source_size(path):
    out = run("ffprobe", "-v", "error", "-select_streams", "v:0",
              "-show_entries", "stream=width,height", "-of", "csv=p=0", path)
    w, h = out.strip().split(",")[:2]
    return int(w), int(h)


def main(config_path):
    base = Path(config_path).resolve().parent
    cfg = json.loads(Path(config_path).read_text(encoding="utf-8"))
    width, height = cfg.get("size", [576, 752])
    clips = cfg["clips"]
    duration = max(c["out"] for c in clips)
    out = (base / cfg["out"]).resolve()
    poster = (base / cfg["poster"]).resolve()
    out.parent.mkdir(parents=True, exist_ok=True)
    poster.parent.mkdir(parents=True, exist_ok=True)

    files = {c["file"]: (base / c["file"]).resolve() for c in clips}
    steps = [
        {"command": "file.import", "params": {"paths": [p.as_posix() for p in files.values()]}},
        {"command": "comp.new", "params": {"name": "Hero", "width": width, "height": height,
                                           "frameRate": 30, "duration": duration,
                                           "background": "#050505", "open": True}},
    ]

    def key(layer, prop, time, value):
        steps.append({"command": "prop.addKey", "params": {
            "layer": layer, "path": f"transform/{prop}", "time": round(time, 3),
            "timeBase": "comp", "value": value}})

    for clip in clips:
        src = files[clip["file"]]
        src_w, src_h = source_size(src)
        cover = max(width / src_w, height / src_h) * 100  # escala mínima para preencher o quadro
        zoom_in, zoom_out = clip.get("zoom", [1.0, 1.05])
        start, end = clip["in"], clip["out"]
        anchor = clip.get("anchor", [src_w / 2, src_h / 2])
        scale = cover * min(zoom_in, zoom_out) / 100
        for point, size, frame in ((anchor[0], src_w, width), (anchor[1], src_h, height)):
            if min(point, size - point) * scale < frame / 2 - 0.5:
                sys.exit(f"{clip['file']} ({start}s): anchor {anchor} deixa borda preta. "
                         "Aumente o zoom ou aproxime o anchor do centro.")
        steps.append({"command": "layer.addItem", "params": {
            "item": src.name, "time": start - clip["src_in"],
            "anchor": anchor,
            "position": [width / 2, height / 2]}})
        steps.append({"command": "layer.timing", "params": {"layer": "#1", "in": start, "out": end}})
        key("#1", "scale", start, [cover * zoom_in] * 2)
        key("#1", "scale", end, [cover * zoom_out] * 2)
        if clip.get("fade_in"):
            key("#1", "opacity", start, 0)
            key("#1", "opacity", start + clip["fade_in"], 100)
        if clip.get("fade_out"):
            key("#1", "opacity", end - clip["fade_out"], 100)
            key("#1", "opacity", end - 0.03, 0)

    # Uma camada de ajuste: o mesmo visual em todos os trechos.
    steps += [
        {"command": "layer.newSolid", "params": {"name": "Grade", "color": "#000000"}},
        {"command": "layer.setSwitch", "params": {"layers": ["Grade"], "switch": "adjustment", "value": True}},
    ]
    for index, (effect, values) in enumerate(cfg.get("grade", GRADE).items(), 1):
        steps.append({"command": "effect.apply", "params": {"effect": effect, "layers": ["Grade"]}})
        for prop, value in values.items():
            steps.append({"command": "prop.set", "params": {
                "layer": "Grade", "path": f"effects/#{index}/{prop}", "value": value}})

    if cfg.get("flashes"):
        steps.append({"command": "layer.newSolid",
                      "params": {"name": "Flash", "color": cfg.get("flash_color", "#f3d9b0")}})
        steps.append({"command": "prop.set",
                      "params": {"layer": "Flash", "path": "transform/opacity", "value": 0}})
        for t in cfg["flashes"]:
            for offset, value in ((-0.1, 0), (0, 55), (0.2, 0)):
                key("Flash", "opacity", t + offset, value)

    work = Path(tempfile.mkdtemp(prefix="hero-"))
    steps_file, project, raw = work / "steps.json", work / "hero.ecproj", work / "hero.mp4"
    steps_file.write_text(json.dumps(steps), encoding="utf-8")
    run(CLI, "run", "--commands", steps_file, "--empty", "--save-as", project)
    run(CLI, "render", project, "--comp", "Hero", "--out", raw, "--format", "h264",
        "--bitrate", cfg.get("bitrate", 1100), "--audio", "off")
    run("ffmpeg", "-v", "error", "-y", "-i", raw, "-c", "copy", "-movflags", "+faststart", out)
    run("ffmpeg", "-v", "error", "-y", "-ss", cfg.get("poster_at", 0.6), "-i", raw,
        "-frames:v", "1", "-c:v", "libwebp", "-quality", "70", poster)
    print(f"video: {out} ({out.stat().st_size / 1e6:.1f} MB, {duration} s)")
    print(f"poster: {poster}")
    print(f"projeto EffectCraft: {project}")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
