# FirstPass

Every rule shown. Every fact cited. A person signs.

FirstPass is a demo prior authorization copilot for small clinics. It checks if approval is needed, finds each required fact in the chart, shows what is missing, tracks the legal deadline and builds the appeal if the plan says no.

Live demo: https://mysunatislam.github.io/

It runs in the browser. There is no server, no key and no cost. All data is synthetic, and nothing is sent to a health plan.

```
npm ci
npm test        # rules, AI score and red team
npm run build   # writes dist/ with one page per route
npm run smoke   # opens every route in Chrome and runs F1 to F10
```

Test results are in `public/test-results.json`, written by the two test commands. The Postgres design is in `data/schema.sql`. Choices made along the way are listed at `/architecture`.

Not affiliated with CMS, the AMA or any health plan. Not medical or legal advice.
