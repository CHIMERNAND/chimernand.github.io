# clarkestudios.com

The Clarke Studios home page, served by GitHub Pages at https://clarkestudios.com/ (DNS on Cloudflare).

- `index.html`, `404.html`, `assets/`: the studio site. Fonts (Fraunces, Instrument Sans; SIL Open Font License) are hosted here so the site makes no third-party requests.
- The home page has an iOS games section (`#ios`) and a Desktop games section (`#desktop`). The desktop section shows Kitchen Table, which plays in a browser, and a placeholder for the games still to come; the comment above it in `index.html` says how to add one.
- `assets/img/social-card.png`: the 1200x630 picture shown when the site is shared as a link.
- `/.well-known/apple-app-site-association`: lets Kitchen Table: Five Hundred invite links (`/five-hundred-site/join/…`) open the app and its App Clip. Don't move or rename it.
- `app-ads.txt`: authorizes Google AdMob to sell ads in all the studio's games that show ads: Rust & Shine, Kitchen Table, Workshop Flow, Periapsis, Ashen Veins, Crystal Hive and Sunken Elixir (publisher pub-7657316151978846). AdMob crawls it at the root of the developer website, so keep it at https://clarkestudios.com/app-ads.txt.
- Game pages live in their own repos and appear under this domain: `five-hundred-site` → `/five-hundred-site/`, `periapsis-site` → `/periapsis-site/`.
- `play/`: Kitchen Table: 500 & Euchre, playable in a browser at https://clarkestudios.com/play/. It is packed from the `five-hundred` repo; don't edit it here. To update it, run `node scripts/pack-web-site.mjs ../chimernand.github.io/play` in that repo, then open a pull request here. `artifacts/web/HOST.md` in that repo says what you should see. `/play/?code=ABC123` opens a friend's table; the invite page (`/five-hundred-site/join/`) links to it.
- `rules/`: plain-English rules pages for 500 and Euchre (`/rules/`, `/rules/five-hundred/`, `/rules/euchre/`), styled by `assets/rules.css`. They follow the rules as Kitchen Table deals them; update them if the game's default rules change.
- App Store links are Apple campaign links: `https://apps.apple.com/app/apple-store/id<app id>?pt=<provider token>&ct=<campaign>&mt=8`. The provider token comes from App Store Connect (Analytics > Acquisition > Campaigns > +). Campaign `site` marks buttons on the home page and game pages; `rules` marks buttons on the rules pages. Results show in App Store Connect under Campaigns once a campaign has five first-time downloads.
