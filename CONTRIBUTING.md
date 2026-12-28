# Add something to throw

1. Make a folder: `throwables/your-thing/` (lowercase letters, digits and dashes).
2. Add `object.png`: your thing, standing upright, on a transparent background. Square, 256 to 1024 pixels, under 400 KB.
3. Add `throwable.json`:

```json
{
  "name": "Rubber duck",
  "by": "your-github-name",
  "says": "QUACK!",
  "size": 0.5
}
```

4. Check it, then throw it:

```
node src/cli.js validate your-thing
node src/cli.js throw your-thing
```

5. Open a pull request **with a GIF of it hitting your screen**.

## Extras

| | |
| :- | :- |
| `size` | Height as a share of the screen, 0.2 to 0.8 |
| `spins` | Turns in the air, 0 to 6 |
| `lands` | Angle it hits at, in degrees |
| `burst.png` | Your own explosion, square and see-through. Without it you get the yellow "SMACK!" |
| `sound.wav` | Your own sound, under 300 KB. The smack must come at **0.42 seconds** |

## Rules

- Draw it or record it yourself, or use something in the public domain, and say which. No game sounds, film clips, logos or cartoon characters.
- Things, not people. No weapons and no gore.
- `says` is a noise, 10 characters at most.

Ideas nobody has made yet: a keyboard, a rubber duck, a wooden spoon, a cactus, a printed copy of the manual.

# Change what gets blocked

The rules are in `src/guard.js`. Add your command to `test/guard.test.js` first, both the version that should be stopped and a similar one that shouldn't, then run `npm test`. A slipper thrown at an innocent command is a bug.
