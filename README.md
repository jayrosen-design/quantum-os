# Inside quantum computers

A 3D website that takes apart the quantum hardware of sixteen companies, plus Bloch OS, a demonstration quantum
operating system. Its apps run quantum simulations in the browser: teleportation, time crystals, a traversable wormhole
model, matter waves, electron clouds, superfluid whirlpools, the Hofstadter butterfly, spreading damage, braided
particles, search, factoring, chemistry, optimization and error correction.

![The home page. A gold and steel quantum refrigerator hangs beside the title "Inside quantum computers".](docs/images/home.jpg)

**On this page:** [Run it](#run-it) · [The website](#the-website) · [Bloch OS](#bloch-os) · [Architecture](#architecture) · [Where things are](#where-things-are) · [Tests](#tests) · [Please note](#please-note)

## Run it

You need Node 22 or later. There is nothing to install and no build step.

```sh
npm start   # http://localhost:4173
npm test    # checks the simulator and the physics behind every app
```

Any static web server also works. Opening `index.html` straight from disk does not, because browsers block modules there.

## The website

### A fall through the refrigerator

The home page opens on the outside of a quantum computer's refrigerator. Scrolling drops you through its plates, each
colder than the last, then onto the chip, one qubit and the junction inside it.

| | | |
| --- | --- | --- |
| ![The top plate at 300 kelvin, with thick black cables entering](docs/images/journey-300k.jpg) | ![The plate at 2.7 kelvin, the temperature of outer space](docs/images/journey-space.jpg) | ![The coldest plate at 0.015 kelvin, above the chip package](docs/images/journey-coldest.jpg) |
| Room temperature, 300 K | As cold as outer space, 2.7 K | The coldest plate, 0.015 K |
| ![A blue chip, 20 millimetres wide, wired into a gold frame](docs/images/journey-chip.jpg) | ![One cross-shaped qubit, 0.30 millimetres wide](docs/images/journey-qubit.jpg) | ![Two metal strips overlapping at a junction 0.2 micrometres wide](docs/images/journey-junction.jpg) |
| The chip, 20 mm | One qubit, 0.30 mm | The junction, 0.2 µm |

### How it works

Seven scenes explain the ideas. You can play with each one, and the odds they show come from a simulator running on the
page.

| | |
| --- | --- |
| ![An arrow inside a glass sphere, 79% likely to read 0 and 21% likely to read 1](docs/images/how-qubit.jpg) | ![Beads sorted into two tubes after repeated measurements, 80% and 20%](docs/images/how-measure.jpg) |
| **A qubit** holds a direction, not just a 0 or a 1 | **Measuring** forces an answer |
| ![Two linked spheres with a CHSH score of 2.85](docs/images/how-pair.jpg) | ![Waves from eight sources adding up at one point on a curved screen](docs/images/how-waves.jpg) |
| **Entanglement:** two qubits share one state | **Interference:** answers add up like waves |
| ![A cube of 4,096 coloured points for 12 qubits](docs/images/how-space.jpg) | ![Three arrows fading at different speeds for a superconducting chip, a trapped ion and a neutral atom](docs/images/how-fading.jpg) |
| **Scale:** every added qubit doubles the space | **Noise:** the world keeps looking |
| ![A patch of 25 small qubits holding up one larger protected qubit](docs/images/how-patch.jpg) | |
| **Error correction:** many weak qubits make one strong one | |

### Sixteen machines

| | | | |
| --- | --- | --- | --- |
| ![IBM Quantum System Two](docs/images/machine-ibm.jpg) | ![Google Willow](docs/images/machine-google.jpg) | ![Microsoft Majorana 2](docs/images/machine-microsoft.jpg) | ![Rigetti Cepheus](docs/images/machine-rigetti.jpg) |
| **IBM** Quantum System Two | **Google** Willow | **Microsoft** Majorana 2 | **Rigetti** Cepheus |
| ![D-Wave Advantage2](docs/images/machine-dwave.jpg) | ![IonQ Tempo](docs/images/machine-ionq.jpg) | ![Infleqtion Sqale](docs/images/machine-infleqtion.jpg) | ![Quantinuum Helios](docs/images/machine-quantinuum.jpg) |
| **D-Wave** Advantage2 | **IonQ** Tempo | **Infleqtion** Sqale | **Quantinuum** Helios |
| ![QuEra Aquila](docs/images/machine-quera.jpg) | ![PsiQuantum Omega](docs/images/machine-psiquantum.jpg) | ![Xanadu Aurora](docs/images/machine-xanadu.jpg) | ![Pasqal Orion](docs/images/machine-pasqal.jpg) |
| **QuEra** Aquila | **PsiQuantum** Omega | **Xanadu** Aurora | **Pasqal** Orion |
| ![Atom Computing AC1000](docs/images/machine-atom.jpg) | ![Amazon Ocelot](docs/images/machine-amazon.jpg) | ![Intel Tunnel Falls](docs/images/machine-intel.jpg) | ![IQM Radiance](docs/images/machine-iqm.jpg) |
| **Atom Computing** AC1000 | **Amazon** Ocelot | **Intel** Tunnel Falls | **IQM** Radiance |

### Inside one machine page

Every machine follows the same path: a tour that opens it up, how it is made, how it computes, how you program it, and
what has and hasn't been shown so far, with numbered sources.

| | |
| --- | --- |
| ![Quantinuum Helios pulled apart into its layers](docs/images/inside-layers.jpg) | ![Google Willow's chip lifted off its base to show 105 qubits](docs/images/inside-chip.jpg) |
| The tour pulls the machine apart (Quantinuum Helios) | Down to the qubits (Google Willow) |
| ![A step-by-step view of a junction being built](docs/images/inside-made.jpg) | ![A coupler opening between two qubits on the chip](docs/images/inside-computes.jpg) |
| How it is made, one step at a time | How it computes, one step at a time |
| ![The software layers beside a short program in Cirq](docs/images/inside-code.jpg) | ![Two columns listing results already demonstrated and questions still open](docs/images/inside-evidence.jpg) |
| The software, with a sample program | What's shown, and what's still open |

### Choosing between them

| | |
| --- | --- |
| ![The row of machine tiles on the home page](docs/images/machines.jpg) | ![Six kinds of qubit side by side, with a chart of speed against memory](docs/images/compare.jpg) |
| All sixteen, filtered by the kind of qubit | Six ways to make a qubit, compared |

### On a phone

![Five phone screens: the home page, IBM Quantum System Two, QuEra Aquila, Teleporter and Time Crystal](docs/images/phones.webp)

## Bloch OS

A pretend operating system for a quantum computer, with windows, a dock, a launcher and eighteen apps. You choose which
machine it emulates. Perfect qubits are there for comparison.

![The Bloch OS desktop with two windows open: a colourful fractal butterfly and two linked whirlpools in a superfluid](docs/images/bloch-os.jpg)

| | |
| --- | --- |
| ![Circuit Studio](docs/images/app-composer.jpg) | ![Teleporter](docs/images/app-teleport.jpg) |
| **Circuit Studio.** Build a circuit and compare perfect qubits with an emulated machine | **Teleporter.** Move a quantum state from Earth to Mars using entanglement and two ordinary bits |
| ![Wormhole](docs/images/app-wormhole.jpg) | ![Time Crystal](docs/images/app-timecrystal.jpg) |
| **Wormhole.** Send a qubit through a simulated traversable wormhole | **Time Crystal.** Kick a ring of spins and watch it answer every second beat |
| ![Wave Tank](docs/images/app-waves.jpg) | ![Electron Cloud](docs/images/app-orbital.jpg) |
| **Wave Tank.** Send one particle through gaps, walls and chaos | **Electron Cloud.** Cut open the shapes an electron makes round an atom |
| ![Superfluid](docs/images/app-vortex.jpg) | ![Fractal Butterfly](docs/images/app-hofstadter.jpg) |
| **Superfluid.** Tie a whirlpool in a knot and see it come undone | **Fractal Butterfly.** Every energy an electron can have in a magnetic field |
| ![Quantum Echo](docs/images/app-echo.jpg) | ![Knot Computer](docs/images/app-braid.jpg) |
| **Quantum Echo.** Change one qubit in 9,025 and follow the damage | **Knot Computer.** Compute by tying the paths of particles in knots |
| ![Molecule Lab](docs/images/app-molecule.jpg) | ![Quantum Search](docs/images/app-grover.jpg) |
| **Molecule Lab.** Find the shape of a molecule from its electrons | **Quantum Search.** Find one item in 1,024 after 25 checks |
| ![Code Breaker](docs/images/app-shor.jpg) | ![Optimizer](docs/images/app-optimizer.jpg) |
| **Code Breaker.** Factor 21 by finding a repeating pattern | **Optimizer.** Anneal a traffic jam into its smoothest flow |
| ![Error Correction](docs/images/app-surfacecode.jpg) | ![Guide](docs/images/app-guide.jpg) |
| **Error Correction.** Keep a fragile qubit alive with a surface code | **Guide.** What this is, why it matters, and a tour |
| ![Terminal](docs/images/app-terminal.jpg) | ![System Monitor](docs/images/app-monitor.jpg) |
| **Terminal.** Type quantum programs and run them | **System Monitor.** Look inside the emulated processor and its job queue |

### What each app calculates

| App | What runs | Size |
| --- | --- | --- |
| Circuit Studio | State-vector simulation, plus a small compiler that fits the circuit to a machine | Up to 10 qubits |
| Teleporter | The full teleportation circuit, with an adjustable link quality | 3 qubits |
| Wormhole | Exact evolution of two entangled copies of a small model of Majorana particles | 7 or 10 particles a side |
| Time Crystal | The repeating circuit from a 2022 experiment, closed into a ring | 10, 12 or 14 qubits a ring |
| Wave Tank | The Schrödinger equation for one particle in two dimensions | 256 × 256 points, which 16 qubits could hold |
| Electron Cloud | The exact electron states of hydrogen, alone and mixed | 64 × 64 × 64 points, which 18 qubits could hold |
| Superfluid | The Gross–Pitaevskii equation for a cloud of atoms sharing one state, with every whirlpool thread traced and its knot named | 64 × 64 × 64 points |
| Fractal Butterfly | The energy bands of an electron on a square grid of atoms in a magnetic field, and the whole number on every gap | Every fraction p/q up to the detail you choose |
| Quantum Echo | How one change spreads through a circuit of Clifford gates, which an ordinary computer can follow exactly | 9,025 qubits, 47 steps |
| Knot Computer | The exact matrix of a braid of Fibonacci anyons, and the knot's Jones polynomial at one point | 4 particles |
| Molecule Lab | Electron integrals, then a tuned quantum circuit, checked against an exact solution | H₂, HeH⁺, H₃⁺ and H₄ |
| Quantum Search | Grover's algorithm, gate by gate | Up to 10 qubits, 1,024 items |
| Code Breaker | Shor's algorithm: order finding, then ordinary arithmetic | 15, 21, 33 and 35 |
| Optimizer | Quantum annealing, following the full state through the schedule | 12 qubits, 4,096 plans |
| Error Correction | Bit flips on a surface code, repaired by an exact matching decoder. No quantum state is needed | 9, 25 or 49 qubits |

## Architecture

The whole site is static files. The browser does all the work: there is no back end, no account and no build step, and
the only library is a bundled copy of Three.js.

### The parts

Dashed arrows load on demand, so 3D models and apps are only fetched when a visitor gets to them.

```mermaid
flowchart TB
  hash(["Address, such as #ibm or #os-shor"]) --> router["Router<br/>js/main.js"]
  router -.-> home["Home page<br/>js/site/home.js"]
  router -.-> page["Machine page<br/>js/site/machine-page.js"]
  router -.-> os["Bloch OS<br/>js/os/shell.js"]
  home -.-> concepts["How it works, 7 scenes<br/>js/concepts"]
  home -.-> machines["16 machines<br/>js/machines"]
  page -.-> machines
  os -.-> apps["18 apps<br/>js/os/apps"]
  machines -.->|"error rates"| sim["Quantum simulator<br/>js/quantum"]
  concepts --> sim
  apps --> sim
  concepts --> core["3D stage, model parts,<br/>charts and logos<br/>js/core"]
  machines --> core
  apps --> core
  core --> three["Three.js<br/>vendor/three"]
```

### Changing page

The part of the address after `#` decides what is shown, so every machine and app can be linked to directly.

```mermaid
flowchart TB
  change(["Address changes"]) --> parse{"What does it name?"}
  parse -->|"nothing, #how,<br/>#machines, #compare"| home["Home page,<br/>at that place"]
  parse -->|"#ibm, #google …"| machine["Machine page"]
  parse -->|"#os, #os-shor,<br/>#os-composer-ibm …"| os["Bloch OS, with that app<br/>and machine"]
  home --> same{"Already on that view?"}
  machine --> same
  os --> same
  same -->|yes| move["Scroll there,<br/>or open the app"]
  same -->|no| prepare["Load the code and data"]
  prepare --> newer{"Has the visitor<br/>moved on since?"}
  newer -->|yes| drop["Drop this one"]
  newer -->|no| swap["Remove the old view,<br/>show the new one"]
```

### One 3D renderer for every scene

Browsers limit how many WebGL contexts a page can have, and the site has dozens of 3D scenes. So one hidden renderer
draws them all, and each picture is copied into an ordinary canvas in the page. The Bloch OS wallpaper is drawn the
same way.

```mermaid
flowchart TB
  subgraph dom["Ordinary canvases in the page"]
    direction LR
    a["Refrigerator"]
    b["Qubit scene"]
    c["Machine tour"]
  end
  dom --> seen["Which are on screen?<br/>IntersectionObserver"]
  seen --> frame
  subgraph frame["Every frame, for each visible scene"]
    direction LR
    update["Match the canvas size,<br/>move the animation on"] --> render["Render on the one<br/>hidden WebGL canvas"]
    render --> copy["Copy the picture into<br/>the scene's own canvas"]
  end
  frame --> speed{"Frames too slow?"}
  speed -->|yes| lower["Drop some effects,<br/>then lower the resolution"]
```

Ambient motion stops when the visitor presses pause or their system asks for reduced motion. `js/core/stage.js` holds
all of this.

### From a 3D scene to a finished picture

Each scene is lit and photographed as if it stood in a studio. Everything here is worked out on the graphics card, with
no photographs or texture files.

```mermaid
flowchart TB
  subgraph scene["The scene"]
    direction TB
    sky["Sky and lamps<br/>sky.js"]
    skin["Surface detail<br/>surface.js"]
    shadow["Soft shadows<br/>stage.js"]
    floor["Mirror floor<br/>floor.js"]
    dust["Dust<br/>air.js"]
  end
  scene -->|"colours brighter than white,<br/>and the depth of every point"| camera
  subgraph camera["The camera: lens.js"]
    direction LR
    ao["Ambient occlusion<br/>and light shafts"] --> glare["Glare"] --> blur["Motion blur"] --> grade["Colour<br/>grading"]
  end
  camera --> canvas(["The scene's canvas"])
```

| Effect | How it is done |
| --- | --- |
| Sky | A high-dynamic-range sky with clouds and softboxes, one for light pages and one for dark. Metal and glass mirror it |
| Surface detail | Procedural noise gives every material small bumps (a normal map) and smudges and scratches (a roughness map). It is drawn at the size that suits the distance, so close-ups stay sharp |
| Subsurface scattering | Plastic and ceramic let the main light in a little way, so they turn gently from light to dark, and thin parts glow when lit from behind |
| Soft shadows | Sharp where things touch, softer with distance, as under a wide lamp |
| Reflections | The floor shows a second drawing of the scene, upside down, that blurs with height |
| Ambient occlusion | Corners and gaps darken by how much of the sky they can see |
| Light shafts and dust | The main light shows in the air of the dark rooms. Both are decoration, and both clear for close-ups |
| Glare and motion blur | Light above white spreads a little, and fast turns smear as they would in a film camera |
| Colour grading | A gentle contrast curve, a slight tint and fine grain. Black, middle grey and white stay put |

Slow devices drop the reflections and light shafts first, then the rest, then resolution. Phones and tablets start one
step down.

### How a machine is put together

A machine is two files. One layout turns them into a page, so all sixteen work the same way.

```mermaid
flowchart LR
  subgraph folder["js/machines/ibm"]
    data["data.js<br/>words, figures, sources"]
    model["model.js<br/>3D models"]
  end
  data --> words["Text, figures, sample code,<br/>evidence and sources"]
  data -->|"chapters"| tour["Scroll tour"]
  model -->|"buildMachine"| tour
  data -->|"made steps"| made["How it is made"]
  model -->|"buildProcess"| made
  data -->|"how steps"| how["How it computes"]
  model -->|"buildCore"| how
  words --> page(["Machine page"])
  tour --> page
  made --> page
  how --> page
  data -->|"emulator: qubits, layout, error rates"| os(["Emulated processor in Bloch OS"])
```

### Running a job in Bloch OS

Terminal and System Monitor share one job queue. Noisy jobs run in short slices, so the page stays responsive.

```mermaid
sequenceDiagram
  actor You
  participant T as Terminal or System Monitor
  participant S as Shared system (system.js)
  participant Q as Simulator (sim.js)
  You->>T: Run a circuit
  T->>S: submit(name, circuit, shots)
  S-->>T: Event: jobs changed (queued)
  Note over S: One job at a time, first in, first out
  alt No noise and nothing measured part-way
    S->>Q: Run once, then sample every shot
    Q-->>S: Counts
  else Noisy, or measured part-way
    loop Until every shot is taken
      S->>Q: One run with random errors
      Q-->>S: Some of the counts
      S-->>T: About every 14 ms: progress, then let the page draw
    end
  end
  S-->>T: Job finished, with counts and a log line
  T-->>You: Bars and results
```

The fifteen experiment apps run their own calculations instead of using this queue, so they can animate each step.

### From a published error rate to a noisy result

Circuit Studio compiles your circuit for the chosen machine, then runs it next to perfect qubits.

```mermaid
flowchart LR
  circuit(["Your circuit"]) --> perfect["Run on<br/>perfect qubits"]
  circuit --> route["Place qubits on the chip<br/>and add swaps"]
  subgraph compile["Compiler: compile.js"]
    route --> lower["Translate to the<br/>machine's own gates"]
    lower --> time["Work out how<br/>long it takes"]
  end
  data[("Machine data.js<br/>layout, speeds, error rates")] --> route
  data --> time
  data --> noise["Convert average gate error<br/>to chance of a random flip<br/>backends.js"]
  lower --> noisy["Run many times<br/>with random errors<br/>sim.js"]
  noise --> noisy
  perfect --> compare(["Side by side"])
  noisy --> compare
```

The noise model is simple: random errors after each gate and wrong readings at the end. Real machines also have errors
that drift, spread and build up in ways this leaves out.

## Where things are

| Folder | What it holds |
| --- | --- |
| `js/main.js` | The router: turns the address into a page |
| `js/machines/<company>` | One machine each: `data.js` has the text, figures and sources, `model.js` the 3D model |
| `js/quantum` | The simulator, noise model and the emulated processors |
| `js/os` | Bloch OS: desktop, windows and one folder per app in `apps/` |
| `js/concepts` | The "How it works" scenes on the home page |
| `js/site` | The home page and the machine page layout |
| `js/core` | Shared 3D stage, its camera, sky, surfaces, floor and dust, model parts, wave pictures, charts and logos |
| `css` | Styles for the site and Bloch OS. Each app keeps its own beside its code |
| `test` | Tests for the simulator and the physics |
| `dev` | Local server and pages for viewing one model or app alone |
| `docs/images` | The screenshots on this page |
| `vendor/three` | Three.js, with its licence |

To add a machine, give it a folder with those two files, a line in `js/machines/index.js`, and a logo in `logos` with its
shape listed in `js/core/logos.js`. To add an app, give it a folder with `index.js` and `style.css`, a line in
`js/os/apps/index.js` and an icon in `js/os/icons.js`.

## Tests

`npm test` runs 192 tests with Node's own test runner. They compare the simulations with known results, such as exact
energies and textbook formulas, and check the Circuit Studio compiler and the Terminal commands. They do not
cover the 3D models or page layout, which were checked by eye in Chromium.

## Please note

- The 3D models are illustrations built from public descriptions. They are simplified and not to scale.
- Light shafts and dust in the dark rooms are there for the look. They stand for nothing in the machines.
- No quantum computer is involved. Every app is a simulation, and its "What's real here" note says what is simplified.
- The companies' code samples were checked against documentation where possible. They have not been run with the companies' own software.
- Company names and logos belong to their owners and only identify the machines. No company endorses this project.
  `logos/sources.txt` lists where each logo came from.
