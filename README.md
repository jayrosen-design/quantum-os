# Inside quantum computers

A 3D website that takes apart the quantum hardware of sixteen companies, plus Bloch OS, a demonstration quantum
operating system. Its apps run small quantum simulations in the browser: teleportation, time crystals, a traversable
wormhole model, search, factoring, chemistry, optimization and error correction.

## Run it

You need Node 22 or later. There is nothing to install and no build step.

```sh
npm start   # http://localhost:4173
npm test    # checks the simulator and the physics behind every app
```

Any static web server also works. Opening `index.html` straight from disk does not, because browsers block modules there.

## Where things are

| Folder | What it holds |
| --- | --- |
| `js/machines/<company>` | One machine each: `data.js` has the text, figures and sources, `model.js` the 3D model |
| `js/quantum` | The simulator, noise model and the emulated processors |
| `js/os` | Bloch OS: desktop, windows and one folder per app in `apps/` |
| `js/concepts` | The "How it works" scenes on the home page |
| `js/site` | The home page and the machine page layout |
| `js/core` | Shared 3D stage, model parts, charts and logos |
| `dev` | Local server and pages for viewing one model or app alone |
| `vendor/three` | Three.js, with its licence |

## Please note

- The 3D models are illustrations built from public descriptions. They are simplified and not to scale.
- No quantum computer is involved. Every app is a simulation, and its "What's real here" note says what is simplified.
- The companies' code samples were checked against documentation where possible. They have not been run with the companies' own software.
- Company names and logos belong to their owners and only identify the machines. No company endorses this project.
  `logos/sources.txt` lists where each logo came from.
