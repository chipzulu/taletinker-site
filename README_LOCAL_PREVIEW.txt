TALETINKER / C.P. HELWEG — LOCAL PREVIEW & DEPLOYMENT (V3.18)

Extract the ZIP. To preview YouTube playback, open a terminal in the extracted folder,
run py -m http.server 8000 --bind 127.0.0.1 and visit http://127.0.0.1:8000/.
The homepage promotion links directly to the book page. The new portrait trailer is embedded on that page and starts when clicked. YouTube playback needs internet access. The Watch on YouTube link is also available.
All page images and CSS work locally. The automatic update checker is deliberately
inactive for file:// previews; it starts working after publishing on GitHub Pages.

TIKTOK CAMPAIGN
The exact #HashTagInterrest fragment on the homepage or the Tingsted book
page opens Amazon directly. Keep the existing campaign URL
https://www.taletinker.com/the-tingsted-cipher.html#HashTagInterrest
Each load picks paperback or Kindle with equal probability. A UK device
time zone selects Amazon.co.uk. Other or unknown zones select Amazon.com.
Only this redirect uses Amazon Attribution. Each market and edition has a
distinct tagged destination. Ordinary Amazon buttons keep their original URLs.
Opening the campaign link even from a local file can register an Amazon click.
Use the offline tests below to avoid sending test traffic.
The early inline script queues one landing with adid HashTagInterrest_Redirect.
This measures attempted redirects. It cannot confirm arrivals, editions or sales.
No edition click or cover is recorded. If JavaScript is unavailable or the
fragment is stripped, the ordinary page remains available. A browser that
blocks navigation can reveal the ordinary page after eight seconds.
The inline scripts must stay identical. Run node check-redirect.cjs offline
to check all routes without opening Amazon or incrementing a live counter.

TINGSTED COVER TEST (OTHER VISITS)
Open the-tingsted-cipher.html locally and reload to try another random draw.
B-vellum, C-manuscript, D-alien-city and E-gold each have a 25% chance.
After eight seconds the selected cover fades to A-published over 1.5 seconds.
Reduced-motion readers get the same eight seconds and an immediate swap.
The published cover is the fallback without JavaScript or on an image error.
Only the novel page adds the active cover to adid, e.g. NoHashTag_E-gold.
Clicks during the fade count for the opening cover. Later clicks use
A-published, with no second landing. These clicks cannot be attributed
back to the opening cover. No rotation history or visitor ID is stored.

TINGSTED COUNTERS
The homepage and novel page each send one landing per page load. Append
#TikTokOrganic to either URL to record that campaign on the landing and
all Tingsted edition clicks. A missing or empty fragment sends NoHashTag.
The initial fragment stays fixed for the page visit. Direct homepage links
to the novel carry it forward. No campaign value is saved in browser storage.
The page never waits for the counter. Normal page requests time out after
three seconds. Failed counts are silently dropped without retrying.
The public test token is in tingsted-metrics.js and the two inline
campaign-redirect scripts. Keep all three in sync. Anyone can read it in a
published page. Before publishing, give /counts its own private password
and use only a public counting token for /count. Blank metricsToken to disable.
Direct file previews skip counting. HTTP previews (including localhost) send
real events. Run node check-metrics.cjs to test offline without adding counts.

EDITION LINKS
Print buttons activate at midnight in Copenhagen on November 14, 2026.
The Kindle preorder link becomes Buy Kindle on November 20 at midnight.
With JavaScript disabled, Kindle on Amazon stays usable and print dates remain visible.
Amazon controls listing availability. Run node check-editions.cjs to check the boundaries.

HOW AUTOMATIC UPDATING WORKS
1. On a new visit (or browser back/forward restore), site-update.js asks for
   /site-version.json?t=TIMESTAMP using fetch with cache: no-store.
2. If the published version is newer than the HTML's version, it fetches the
   same HTML page under a fresh ?v=VERSION&_refresh=TIMESTAMP URL.
3. It only reloads if the fetched HTML actually contains the new version meta.
   This prevents reloading too early while GitHub Pages is still propagating.
4. sessionStorage prevents the same tab from auto-reloading repeatedly for
   the same page and version. Navigation and existing hash fragments survive.
5. A failed request does nothing; the normal page stays visible.

IMPORTANT LIMITATIONS
- Visitors whose cached pages do not YET contain this checker must load the
  newly published HTML normally once before automatic updating can work.
- GitHub Pages' caching / CDN propagation still determines when new HTML is
  available; this script does not override HTTP response headers.
- The checker runs on page visits; it does not interrupt someone actively
  reading a page or composing a contact message.

NEXT WEBSITE RELEASE (e.g., 3.19)
- Increase the version in site-version.json (e.g., "3.19").
- Change <meta name="site-version" content="3.18"> to 3.19 in every real HTML page.
- Change ?v=3.18 to ?v=3.19 in CSS, image and site-update.js references.
- If you change site-update.js, also update its ?v= reference accordingly.
- Keep the canonical URLs and book-page filenames unchanged for search engines.
- Test locally, commit and push when ready.

PUBLISHING
Copy/merge these files into your local Git Homepage directory, leaving .git
untouched, then:
  git status
  git add .
  git commit -m "Publish C.P. Helweg identity-only site V3.18"
  git push

Your existing short-read Amazon links and all novel links are preserved.
The contact form uses the existing Formspree endpoint and needs internet access.

