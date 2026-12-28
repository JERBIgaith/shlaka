#!/usr/bin/env python3
"""Rebuilds the images from the SVGs, and the sounds from nothing.

Only maintainers need this. Needs rsvg-convert, numpy and the Anton font (OFL).
Contributors can just add an object.png.
"""
import json, math, pathlib, random, subprocess, sys, wave
import numpy as np

ROOT = pathlib.Path(__file__).resolve().parent.parent
RATE = 44100
IMPACT = 0.42  # seconds; keep in step with src/choreo.js


def png(svg, out, size):
    subprocess.run(["rsvg-convert", "-w", str(size), "-h", str(size), "-o", str(out)], input=svg.encode(), check=True)


def burst(text, fill="#ffd21f", edge="#e5342b", seed=4):
    rnd = random.Random(seed)
    def star(outer, inner, n=15):
        pts = []
        for i in range(n * 2):
            r = (outer if i % 2 == 0 else inner) * (1 + rnd.uniform(-.09, .09))
            a = math.pi * i / n - math.pi / 2
            pts.append(f"{512 + r * math.cos(a) * 1.0:.1f},{512 + r * math.sin(a) * .8:.1f}")
        return " ".join(pts)
    size = min(250, 1150 / max(len(text), 4))
    label = (f'<g transform="rotate(-7 512 512)" font-family="Anton" font-size="{size:.0f}" text-anchor="middle">'
             f'<text x="512" y="{905:.0f}" stroke="#2a1410" stroke-width="46" stroke-linejoin="round" fill="#2a1410">{text}</text>'
             f'<text x="512" y="{905:.0f}" fill="#fff">{text}</text></g>')
    rnd.seed(seed); outer = star(495, 335)
    rnd.seed(seed); inner = star(415, 280)
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">'
            f'<g transform="translate(0 -60)"><polygon points="{outer}" fill="{edge}" stroke="#2a1410" stroke-width="16" stroke-linejoin="round"/>'
            f'<polygon points="{inner}" fill="{fill}"/></g>{label}</svg>')


def sound(path, wet=False, crunch=False, seed=1):
    rng = np.random.default_rng(seed)
    n = int(RATE * 1.0)
    t = np.arange(n) / RATE
    # Whoosh: noise through a band that rises as the thing gets closer, chopped by its spin.
    noise = rng.standard_normal(n)
    out = np.zeros(n); lo = band = 0.0
    centre = 350 + 1500 * np.clip(t / IMPACT, 0, 1) ** 2
    for i in range(int(RATE * (IMPACT + .03))):
        f = 2 * math.sin(math.pi * centre[i] / RATE)
        lo += f * band
        hi = noise[i] - lo - .45 * band
        band += f * hi
        out[i] = band
    out *= np.clip(t / IMPACT, 0, 1) ** 2.2 * (t < IMPACT) * (.7 + .3 * np.sin(2 * np.pi * 7 * t)) * .22
    # Smack: a very short crack, a flat rubbery body and a low thump.
    s = np.maximum(t - IMPACT, 0); on = t >= IMPACT
    crack = rng.standard_normal(n) * np.exp(-s * 210)
    body = np.convolve(rng.standard_normal(n), np.ones(9) / 9, "same") * np.exp(-s * 38) * 1.5
    thump = np.sin(2 * np.pi * (70 * s + 95 / 28 * (1 - np.exp(-s * 28)))) * np.exp(-s * 20)
    hit = crack * .9 + body * .75 + thump * .8
    if wet:
        wob = np.sin(2 * np.pi * (260 * s + 14 * np.sin(2 * np.pi * 11 * s))) * np.exp(-s * 13) * .5
        hit = crack * .35 + body * 1.0 + thump * .7 + wob
    if crunch:
        grains = (rng.random(n) < .012) * rng.standard_normal(n) * np.exp(-s * 13) * 2.2
        hit = crack * .6 + np.convolve(grains, np.exp(-np.arange(60) / 9), "same") + thump * .5
    out += hit * on
    for delay, gain in ((.031, .2), (.053, .13), (.089, .07)):  # a small room
        d = int(delay * RATE); out[d:] += out[:-d] * gain
    out = np.tanh(out * 1.35); out *= np.minimum(1, (1.0 - t) * 12)
    out = (out / np.abs(out).max() * .82 * 32767).astype("<i2")
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(RATE); w.writeframes(out.tobytes())


for folder in sorted((ROOT / "throwables").iterdir()):
    if not (folder / "object.svg").exists():
        continue
    info = json.loads((folder / "throwable.json").read_text())
    png((folder / "object.svg").read_text(), folder / "object.png", 720)
    colours = {"fish": ("#bdf0ff", "#1f7fb8"), "baguette": ("#fff3cf", "#d9822b")}.get(folder.name, ("#ffd21f", "#e5342b"))
    png(burst(info["says"], *colours), folder / "burst.png", 900)
png(burst("SMACK!"), ROOT / "throwables" / "burst.png", 900)
sound(ROOT / "throwables" / "sound.wav")
sound(ROOT / "throwables" / "fish" / "sound.wav", wet=True, seed=2)
sound(ROOT / "throwables" / "baguette" / "sound.wav", crunch=True, seed=3)
print("done")
