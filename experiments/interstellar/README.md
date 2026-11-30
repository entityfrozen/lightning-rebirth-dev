# Interstellar version inventory

The upstream Interstellar 6.4.0 manifest specifies `@useinterstellar/scramjet` and its lockfile resolves `1.1.0-fixed` (SHA-512 integrity `9XQLTUkz15pjWheAALjkqlP4fUhnd9nNSEul8FprWpODFn2ha7DpkdEe/Q06KpbGGchB+BqxkgqkIZwGw87EEg==`). Sources: [manifest](https://github.com/UseInterstellar/Interstellar/blob/main/package.json), [lockfile](https://github.com/UseInterstellar/Interstellar/blob/main/pnpm-lock.yaml).

Chroma uses Scramjet 2.1.0 and controller 0.1.0. The 1.x fork is not a drop-in replacement for the 2.x controller and service worker. This standalone experiment pins the fork for local package inventory and WASM header checks, without modifying production or running any proxy.

From this directory: `npm install --ignore-scripts` and `npm run check`. Review upstream license and source terms before distributing a modified runtime. No browser session or outbound relay is started by the check.
