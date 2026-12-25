# **Architecture Discussion: Packaging TypeScript, Rust, and Native Sidecars with Bun**

**Date:** December 25, 2026

**Status:** Draft for Review

**Scope:** Evaluating packaging, native-bridging, sidecar-bundling, and repository topology options for distributing a TypeScript application with Rust components and external CLI dependencies (ripgrep, fzf, and chroma) as a single standalone executable.

# **1\. Context & Packaging Landscape**

When distributing a TypeScript application with all dependencies in a single bundle, the primary architectural fork is whether the target machine already has a JavaScript runtime installed:

| Approach | Primary Tools | Output Artifact | Cross-Compilation | Best Fit |
| :---- | :---- | :---- | :---- | :---- |
| **Single JS Bundle** (Runtime required) | `esbuild`, `@vercel/ncc`, Rollup/Webpack | 1 `.js` file (KB–few MB) | N/A (portable JS) | Serverless (AWS Lambda), containers, internal scripts |
| **Standalone Executable** (Zero dependencies) | `bun build --compile` / `bun compile`, `deno compile`, Node.js SEA | Self-contained binary (50–150 MB) | Yes (Bun & Deno); Limited (Node SEA) | End-user CLIs and local developer tools |

**Selected Direction:** Standalone executable via **Bun** (`bun build --compile` / `bun compile`). Bun bundles TypeScript and npm dependencies, supports cross-compilation across macOS, Windows, and Linux (including `musl` targets), and avoids the multi-step friction and larger baseline size of Node.js SEA. See the [Bun Single-file Executable documentation](https://bun.com/docs/compiler/executables) for full compiler details.

# **2\. Core Constraint: The /\$bunfs/ Virtual Filesystem**

Bun embeds static assets into an internal virtual filesystem (/\$bunfs/). However, the host operating system kernel cannot directly `exec()` a binary or `dlopen()` a shared library from inside `/$bunfs/`.

Every architectural decision for our Rust layer and external CLI dependencies flows from how we cross this OS boundary cleanly without hurting startup latency or triggering OS security heuristics.

# **3\. Rust Integration Options**

We have three options for bridging our Rust code into the compiled Bun executable:

| Option | Build Artifact | /\$bunfs/ Behavior | Trade-offs |
| :---- | :---- | :---- | :---- |
| **N-API (`napi-rs`)** | `.node` native addon | **Auto-handled** by Bun | Best stability, automatic TypeScript type generation, async worker support; slight N-API serialization overhead |
| **`bun:ffi` (`cdylib`)** | `.dylib` / `.so` / `.dll` | Requires manual extraction to disk before `dlopen()` | Fastest for tight synchronous C-ABI loops (2–6x faster than N-API); experimental API, manual memory management |
| **WebAssembly (WASM)** | `.wasm` module | **Runs in-memory** via `Bun.file().arrayBuffer()` | Zero OS-specific build matrix; sandboxed (no raw OS syscalls without WASI) |

**Operational Heuristic:**

* Default to **`napi-rs`** for any Rust code requiring OS access, async I/O, or rich data structures.  
* Reserve **WASM** for pure-compute modules (parsing, hashing, compression) where eliminating the native build matrix is worth the sandbox constraint.  
* Use **`bun:ffi`** only if profiling proves N-API call overhead is a real bottleneck on a tight synchronous hot path.

# **4\. External Executable Dependencies (Sidecar Binaries)**

Our current dependency list includes `ripgrep` (`rg`), `fzf`, and `chroma`. Each has distinct packaging and runtime characteristics:

| Dependency | Runtime / Artifact | Approx. Size | Recommended Strategy | Operational Quirks |
| :---- | :---- | :---- | :---- | :---- |
| **ripgrep (`rg`)** | Static Rust binary | \~4–6 MB | Embed as sidecar (or link ignore \+ grep-searcher crates directly in Rust) | Trivial to spawn; use `--json` for structured output. Only replace with Rust crates if spawn overhead hurts at high call frequency. |
| **fzf** | Static Go binary | \~3–5 MB | Embed as sidecar | **Interactive TTY wiring required:** pipe candidates into `stdin`, capture selection from `stdout`, and set `stderr: "inherit"` so `fzf` renders its TUI. |
| **Chroma** *(alecthomas/chroma)* | Static Go binary | \~12–15 MB | Embed as sidecar | Static binary with zero dynamic library dependencies; follows the same extract-and-cache pattern. |
| **ChromaDB** *(Vector DB)* | Python / Rust server | Heavy | **Do not embed Python; use its Rust server binary, remote HTTP, or replace with embedded sqlite-vec / lancedb in Rust** | Embedding a Python virtual environment inflates a \~75 MB CLI into a \~500 MB maintenance liability. |

*Note: Confirm whether "Chroma" refers to `alecthomas/chroma` (syntax highlighter) or ChromaDB (vector database). Assuming the Go highlighter, all three sidecars are static binaries totaling \~22 MB, keeping the complete standalone executable around 70–85 MB.*

## **Extract-and-Cache Pattern**

To avoid re-extracting binaries on every invocation (which degrades startup time and leaks temp files):

* Embed target-specific binaries at build time using `import binPath from "./bin/<tool>" with { type: "file" };`.  
* On first run, extract them into a deterministic, version- or content-hashed cache directory (e.g., `~/.cache/<app-name>/<build-hash>/bin/`).  
* On macOS/Linux, apply `chmod 0o755` immediately after writing.  
* On subsequent runs, perform a single existence check (\~0.2 ms) before calling `Bun.spawn()`.  
* In local development (`bun run dev`), fall back to `$PATH` binaries so engineers do not need to recompile to iterate.

## **OS Security & Distribution Gotchas**

* **Windows Defender:** A binary that writes another `.exe` into `%TEMP%` and immediately spawns it matches dropper malware heuristics. Both the outer Bun executable and embedded `.exe` sidecars should be code-signed for Windows distribution.  
* **macOS Gatekeeper:** Always set executable permissions (`0o755`) after extraction, and ensure proper code signing and notarization so extracted binaries are not quarantined.

# **5\. Bun Compiler Flags & Runtime Optimizations**

Bun offers several build-time flags that affect binary size, startup latency, and memory footprint:

* **`bun build --compile --target=<triple>`**: Cross-compiles the TypeScript/JS host across macOS, Linux (`glibc` and `musl`), and Windows. Note that Bun does **not** cross-compile Rust addons or sidecar binaries—our build script must compile/fetch native artifacts per target triple (e.g., using `cargo-zigbuild` or `cross` for Rust) and stage them before invoking Bun.  
* **`--bytecode` \+ `--minify`**: Pre-compiles JavaScript to JavaScriptCore bytecode to skip parsing at startup. Best generated in CI and never committed to git, as bytecode is tied to the exact Bun/JSC version.  
* **`--trim`** *(experimental)*: Strips the bundled Bun CLI, package manager, test runner, and type checker from the executable to reduce size. Requires testing all runtime code paths, as dynamic API lookups can be stripped unless allowlisted.  
* **`bun compile` (`--aot`)** *(experimental, introduced in Bun 1.5)*: Ahead-of-time compilation to machine code for faster startup and lower memory usage, with stricter runtime constraints (e.g., disables `eval()`/`new Function()`, `.env`, and `bunfig.toml` loading by default). See [Bun's homepage benchmarks](https://bun.com/) and [community analysis of Bun AOT and `--trim`](https://ai.satyajit.si/articles/bun-aot) before enabling in production.

# **6\. Repository & Build Topology Options**

We evaluated whether to keep the runtime packager in the main repository or split it into a separate project:

| Topology | Structure | Operational Friction | Best When |
| :---- | :---- | :---- | :---- |
| **Option A: Single Repo \+ Build Script** | Single `package.json` with `scripts/build.ts` | Lowest | Small team, 1 TS app, 1 Rust crate |
| **Option B: Monorepo Workspace (`packages/runtime`)** *(Recommended)* | Dedicated workspace package for sidecar manifest, extractor, and compile entry | **Optimal balance** | App combines TS \+ Rust (`napi-rs`) \+ multiple native sidecars |
| **Option C: Separate Release Repo** | Independent repo pulling compiled artifacts from app repo | Highest (two-repo PRs, version/tag skew) | Strict air-gapped signing boundaries or 3+ unrelated apps sharing one packager |

## **Recommended Monorepo Layout (Option B)**

```
my-app/
├── packages/
│   ├── core/          # Pure TypeScript app logic (no packaging or target awareness)
│   ├── native/        # Rust crate (napi-rs or cdylib)
│   └── runtime/       # Packager: manifest.json (versions + SHA-256), sidecars.ts, build.ts
├── Cargo.toml         # Rust workspace
└── package.json       # Bun workspaces
```

**Operational Heuristic:** Coupling follows release cadence. Because TypeScript CLI logic, Rust bindings, and sidecar flags (`rg --json`, `fzf` options) must stay in sync at runtime, keeping them in the same commit history eliminates version-skew overhead while preserving clean horizontal separation via workspaces.

# **7\. Industry Precedents**

This exact "Bun standalone binary \+ native sidecars" pattern is proven in high-volume production developer tools:

* **Claude Code (Anthropic):** Ships as a `bun build --compile` standalone executable bundling native utilities like `ripgrep` so developers get fast local search with zero Node.js setup.  
* **OpenCode:** Compiles standalone Bun executables across macOS, Windows, and Linux (`glibc` and `musl`, plus baseline x64 builds) and distributes an optional thin npm wrapper that downloads the matching pre-compiled binary at install time.  
* **Tigris CLI:** Added a parallel `bun build --compile` entry point alongside its npm package, inlining static specs into a \~60 MB binary with faster file upload performance ([Tigris CLI Bun migration case study](https://www.tigrisdata.com/blog/using-bun-and-benchmark/)).  
* **VS Code:** Established the long-standing operational precedent of delegating workspace search to a bundled platform-specific `ripgrep` binary rather than implementing search in JavaScript.

# **8\. Open Decisions for Discussion**

* **Clarify Chroma Dependency:** Confirm whether we are bundling `alecthomas/chroma` (Go syntax highlighter) or ChromaDB (vector database).  
* **Target Platform Matrix:** Finalize supported OS/architecture targets (macOS arm64/x64, Linux x64/arm64 `glibc` vs. `musl`, Windows x64) and whether baseline non-AVX2 x64 builds are needed.  
* **Distribution Channels:** Decide between direct GitHub Releases/Homebrew binaries only vs. adding a thin npm wrapper package (OpenCode pattern).  
* **Signing & Notarization:** Determine code-signing certificates and CI pipeline setup for macOS notarization and Windows Authenticode signing (for both outer binary and extracted `.exe` sidecars).  
* **Compiler Stability Bar:** Decide whether to ship on stable `bun build --compile --bytecode --minify` initially or evaluate experimental `--trim` / `bun compile` (`--aot`) flags in CI.

