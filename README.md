# capsoryn-web

Dashboard for [Capsoryn](https://github.com/capsoryn/capsoryn): see your agents, follow a run live, move back to a checkpoint, fork from one, hand a task to another model, compare branches and check the record.

It is a client for `capsoryn serve` and talks to it through `/api` on the same origin.

```bash
pip install 'capsoryn[server] @ git+https://github.com/capsoryn/capsoryn'
capsoryn serve                      # API on 127.0.0.1:7777, local mode, no sign-in

pnpm install
pnpm dev                            # http://localhost:3000
```

Set `CAPSORYN_API` if the API runs elsewhere (default `http://127.0.0.1:7777`). For a production build, set it when you run `pnpm build`.

## Pages

- **Overview**: start a new agent; list of agents with state, model calls and spend.
- **Agent**: a 3D machine that reacts to the run (metal blocks: the saved work, light in the core: the model), the history line with model handovers, crashes and checks marked (click a checkpoint to restore or fork from it), live activity, the full conversation, branch comparison with *Adopt*, and receipts with *Check on-chain receipts*.

## Hosted mode

With `capsoryn serve --hosted --domain app.example`, people sign in with their wallet (Sign-In with Ethereum, Robinhood Chain), or with email or a wallet through [Privy](https://privy.io) if you add `--privy-app-id`. Each account sees only its own agents, runs use Docker and the offered models only, and wait in a queue. The home page shows the daily limits. The dashboard contacts Privy only when the server has a Privy app id. See the [security model](https://capsoryn.xyz/docs/security/) before you open it to people you don't know.

License: Apache-2.0
