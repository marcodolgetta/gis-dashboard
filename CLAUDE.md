# Rules for working on this project

## Never share private keys
- Never put API keys, map keys, tokens, passwords or any other credential into a file in
  this repository, into a commit, into a code example, or into a message or published page.
- Keys (NASA FIRMS, Windy Webcams, OpenWeatherMap and any future ones) are entered by each
  person in the dashboard's Settings and stay in their own browser, or in `settings.json`
  next to `serve.py` on their own computer. `settings.json` must never be committed.
- Before every commit or upload, check the changed files for anything that looks like a key.
  If one is found, stop, remove it, and tell the owner. A key that was ever pushed must be
  treated as exposed: the owner should revoke it and create a new one.
- Settings export codes ("Copy my code") contain keys: never paste one into the repository
  or a public place.
