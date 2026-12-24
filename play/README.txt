Kitchen Table: 500 & Euchre — website pack
==========================================

Upload EVERYTHING in this folder to a public path on your site
(for example https://clarkestudios.com/play/ or a GitHub Pages folder).

Keep the folder shape:
  index.html
  vendor/          (supabase.js, qrcode.js, licenses)
  euchre/          (index.html, app.js, engine.js, net.js)
  site/            (computer layout, keyboard play, icons)
  sw.js            (keeps the bots playable without internet)
  .nojekyll
  README.txt       (optional on the live site)

No build step beyond this pack. No Node on the server. HTTPS is fine;
a plain static host (GitHub Pages, Netlify, S3, your own nginx) is enough.

Open the folder's index.html in a browser. You should see:
  1. Card Night — pick Five Hundred or Euchre
  2. Five Hundred Home with Learn to Play, Play the Bots, Play with Friends
  3. A "Get the iPhone app" card (Full Table stays in the App Store here)
  4. Play the Bots → Deal me in deals a hand against Standard bots offline

Online tables still talk to the same Supabase project as the iPhone app.
If the network is down, bots still work; online shows a plain offline message.

This pack sets window.KT_SITE so the website does not unlock Full Table for free.
The iPhone / Capacitor app is unchanged — it never sets KT_SITE.

Source of truth stays artifacts/web/ in the five-hundred repo. Re-run:
  node scripts/pack-web-site.mjs
after you change the game, then re-upload this folder.
