# FiveM reliability

When editing a FiveM resource, inspect `fxmanifest.lua`, client/server boundaries, NUI callbacks, dependency declarations, and framework initialization before changing code.

- Support QBCore, Qbox, ESX, and NeonCore through explicit adapters; never assume exported names.
- Ensure every NUI callback always responds, including error paths, so browser overlays cannot remain black.
- Pair every `SetNuiFocus(true, true)` flow with tested close, escape, resource-stop, and failure cleanup.
- Validate HTML entry paths, case-sensitive asset names, Lua syntax, events, SQL, and required dependencies.
- Never trust client-supplied money, jobs, permissions, identifiers, or inventory values.
- Run the built-in FiveM audit and relevant repository tests before reporting completion.
