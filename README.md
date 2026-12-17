# capsoryn-web

Dashboard for [Capsoryn](https://github.com/capsoryn/capsoryn): see your agents, follow a run live, move back to a checkpoint, fork from one, hand a task to another model, compare branches and check the record.

It is a client for `capsoryn serve` and talks to it through `/api` on the same origin.

```bash
pip install 'capsoryn[server]'
capsoryn serve                      # API on 127.0.0.1:7777, local mode, no sign-in

pnpm install
pnpm dev                            # http://localhost:3000
```

Set `CAPSORYN_API` if the API runs elsewhere (default `http://127.0.0.1:7777`).

## Pages

- **Overview**: start a new agent; list of agents with state, model calls and spend.
- **Agent**: the checkpoint strand (click a checkpoint to restore or fork from it), live activity, the full conversation, branch comparison with *Adopt*, and receipts with *Check on-chain receipts*.

## Hosted mode

With `capsoryn serve --hosted --domain app.example`, people sign in with their wallet (Sign-In with Ethereum, Robinhood Chain). Each wallet sees only its own agents, runs use Docker and the offered models only, and model costs are deducted from that wallet's credits. Credits can't be transferred.

License: Apache-2.0
