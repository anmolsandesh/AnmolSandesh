import assert from "node:assert/strict";
import test from "node:test";
import { discoverFeedsFromWebsiteUrl } from "@/lib/newsroom/feed-discovery";
import { parseRssOrAtomFeed } from "@/lib/newsroom/rss-parser";
import {
  convertWebHtmlToRss,
  convertWebLinkToRss,
  isConvertedWebFeedUrl,
  stripConverterMarker,
  toConvertedWebFeedUrl,
} from "@/lib/newsroom/web-to-rss";

const PUBLIC_DNS = async () => [{ address: "93.184.216.34" }];

test("Web-to-RSS converter extracts category HTML cards + JSON-LD into valid RSS 2.0 XML", () => {
  const html = `<!doctype html>
  <html lang="hi">
    <head>
      <title>मध्य प्रदेश समाचार - नईदुनिया</title>
      <script type="application/ld+json">
        {
          "@context": "https://schema.org",
          "@type": "ItemList",
          "itemListElement": [
            {
              "@type": "ListItem",
              "position": 1,
              "url": "https://www.naidunia.com/madhya-pradesh/bhopal-smart-city-project-update-123456.html",
              "name": "भोपाल में स्मार्ट सिटी परियोजना का दूसरा चरण अगले माह शुरू होगा",
              "description": "नगरीय प्रशासन विभाग ने भोपाल के नए कॉरिडोर को मंजूरी दी।"
            }
          ]
        }
      </script>
    </head>
    <body>
      <nav>
        <a href="/login">Login Portal Access Now</a>
        <a href="/madhya-pradesh">मध्य प्रदेश मुख्य समाचार होम</a>
      </nav>
      <main>
        <article>
          <h2><a href="/madhya-pradesh/indore-clean-energy-plant-approved-789123.html">इंदौर में स्वच्छ ऊर्जा संयंत्र के लिए राज्य कैबिनेट से बड़ी स्वीकृति</a></h2>
          <p>इंदौर औद्योगिक क्षेत्र में हरित ऊर्जा उत्पादन को बढ़ावा मिलेगा।</p>
          <time datetime="2026-12-04T09:15:00Z">4 दिसंबर 2026</time>
          <img src="/assets/indore-plant.jpg" alt="इंदौर" />
        </article>
        <article>
          <h2><a href="https://www.naidunia.com/madhya-pradesh/bhopal-smart-city-project-update-123456.html?utm_source=listing">भोपाल में स्मार्ट सिटी परियोजना का दूसरा चरण अगले माह शुरू होगा</a></h2>
        </article>
      </main>
    </body>
  </html>`;

  const result = convertWebHtmlToRss(
    html,
    "https://www.naidunia.com/madhya-pradesh",
  );

  assert.equal(result.channelTitle, "मध्य प्रदेश समाचार - नईदुनिया");
  assert.equal(
    result.converterFeedUrl,
    "https://www.naidunia.com/madhya-pradesh#anmol-web-rss",
  );
  assert.equal(result.items.length, 2);
  assert.equal(
    result.items[0].link,
    "https://www.naidunia.com/madhya-pradesh/bhopal-smart-city-project-update-123456.html",
  );
  assert.equal(
    result.items[1].imageUrl,
    "https://www.naidunia.com/assets/indore-plant.jpg",
  );

  const reparsed = parseRssOrAtomFeed(result.rssXml, result.websiteUrl);
  assert.equal(reparsed.format, "rss2");
  assert.equal(reparsed.items.length, 2);
});

test("Web-to-RSS converter extracts Next.js __NEXT_DATA__ embedded category stories", () => {
  const nextData = {
    props: {
      pageProps: {
        stories: [
          {
            headline: "ग्वालियर और उज्जैन के बीच नई एक्सप्रेस रेल सेवा को हरी झंडी मिली",
            url: "/madhya-pradesh/gwalior-ujjain-express-rail-service-901234",
            summary: "यात्रियों के समय में दो घंटे की बचत होगी और पर्यटन बढ़ेगा।",
            publishedAt: "2026-12-04T08:00:00Z",
          },
        ],
      },
    },
  };

  const html = `<html><head><title>क्षेत्रीय समाचार</title><script id="__NEXT_DATA__" type="application/json">${JSON.stringify(nextData)}</script></head><body><main></main></body></html>`;
  const result = convertWebHtmlToRss(html, "https://newsportal.in/madhya-pradesh");
  assert.equal(result.items.length, 1);
  assert.equal(
    result.items[0].link,
    "https://newsportal.in/madhya-pradesh/gwalior-ujjain-express-rail-service-901234",
  );
  assert.ok(result.rssXml.includes("<rss version=\"2.0\">"));
});

test("Converter URL markers round-trip cleanly and enforce SSRF validation", async () => {
  const marked = toConvertedWebFeedUrl("https://www.naidunia.com/madhya-pradesh");
  assert.equal(isConvertedWebFeedUrl(marked), true);
  assert.equal(isConvertedWebFeedUrl("https://www.naidunia.com/rss.xml"), false);
  assert.equal(
    stripConverterMarker(marked),
    "https://www.naidunia.com/madhya-pradesh",
  );

  await assert.rejects(() =>
    convertWebLinkToRss("http://127.0.0.1/internal-admin", {
      dnsLookup: PUBLIC_DNS,
    }),
  );
});

test("discoverFeedsFromWebsiteUrl returns HTML converter candidate for category web link without native category RSS", async () => {
  const categoryHtml = `<html><head><title>मध्य प्रदेश समाचार</title></head><body><main>
    <article>
      <h2><a href="/madhya-pradesh/jabalpur-it-park-expansion-plan-445566">जबलपुर आईटी पार्क विस्तार योजना के लिए नए निवेश प्रस्ताव मंजूर</a></h2>
      <p>स्थानीय युवाओं के लिए रोजगार के नए अवसर तैयार किए जा रहे हैं।</p>
    </article>
  </main></body></html>`;

  const candidates = await discoverFeedsFromWebsiteUrl(
    "https://www.examplehindi.com/madhya-pradesh",
    {
      dnsLookup: PUBLIC_DNS,
      fetchImpl: async (input) => {
        const url = String(input);
        if (url === "https://www.examplehindi.com/madhya-pradesh") {
          return new Response(categoryHtml, {
            status: 200,
            headers: { "content-type": "text/html; charset=utf-8" },
          });
        }
        return new Response("Not Found", { status: 404 });
      },
    },
  );

  assert.equal(candidates.length, 1);
  assert.equal(candidates[0].sourceMethod, "html_converter");
  assert.equal(
    candidates[0].feedUrl,
    "https://www.examplehindi.com/madhya-pradesh#anmol-web-rss",
  );
  assert.equal(candidates[0].itemCount, 1);
  assert.ok(candidates[0].rssXml?.includes("<item>"));
});
