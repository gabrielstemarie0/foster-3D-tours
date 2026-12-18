# Foster 3D Tours website

Static site (plain HTML/CSS/JS, no build step), hosted on Cloudflare Pages at https://foster3dtours.com.
`functions/_middleware.js` sends www and the old pages.dev address to the main domain.

## Quick edits (top of `main.js`)
- `WEB3FORMS_KEY`: free key from web3forms.com so quote requests land in foster3dtours@gmail.com. Without it, the form opens the visitor's email app.
- `TOURS`: the portfolio. Each entry is a Matterport model ID (the part after `?m=` in a tour link), a title and a type.

## Cloudflare Pages settings
- Framework preset: None
- Build command: (leave empty)
- Build output directory: `/`

## Equationle (`/equation/`)
Daily timed maths game. The equation is generated from the UTC date, so no data file is needed.
The global leaderboard (`functions/api/equation.js`) needs a Cloudflare D1 database bound to the Pages project as `DB`:
create it, run `equation/schema.sql` against it, then add the binding under Settings > Functions > D1 bindings.
Without it the game still works, but only shows your own time (no leaderboard or percentile).

## Gibberdle (`/gibberish/`)
Daily "Incohearent"-style game: 3 cards a day, each a word spelled as gibberish. Each card is worth 100 points, minus 1 per second.
Cards are picked from `gibberish/data.js` by UTC date, so there is no backend. Add more `[answer, gibberish]` pairs there any time (use `"a|b"` to accept two spellings).
