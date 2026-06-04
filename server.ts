import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import Parser from "rss-parser";
import axios from "axios";
import * as cheerio from "cheerio";
import { GoogleGenAI, Type } from "@google/genai";

const ai = process.env.GEMINI_API_KEY ? new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY }) : null;

// ==========================================
// 1. CONFIGURATION
// ==========================================
const KATA_KUNCI = [
  "pemerintah kabupaten buton",
  "pemerintah daerah buton",
  "pemerintah buton",
  "pemkab buton",
  "pemda buton",
  "bupati buton",
  "alvin akawijaya putra",
  "bupati alvin",
];

const PENGECUALIAN = [
  "buton tengah",
  "buton selatan",
  "buton utara",
  "buteng",
  "busel",
  "butur",
  "polres buton",
  "kapolres buton",
];

const S_POSITIF = [
  "prestasi", "penghargaan", "sukses", "membangun", "bantuan",
  "meresmikan", "juara", "aman", "optimal", "kerja sama",
  "surplus", "pujian", "terima",
];

const S_NEGATIF = [
  "korupsi", "diduga", "pungli", "rusak", "demo", "protes",
  "macet", "gagal", "banjir", "kritik", "ditangkap", "kasus",
  "masalah", "sengketa", "kecewa",
];

function analisis_sentimen_sederhana(teks: string) {
  const teks_lower = teks.toLowerCase();
  
  // Using simple word presence as per original python script
  let skor_positif = S_POSITIF.filter((kata) => teks_lower.includes(kata)).length;
  let skor_negatif = S_NEGATIF.filter((kata) => teks_lower.includes(kata)).length;

  if (skor_positif > skor_negatif) return "Positif";
  if (skor_negatif > skor_positif) return "Negatif";
  return "Netral";
}

const DAFTAR_RSS_LOKAL = [
  "https://panduanrakyat.com/feed/",
  "https://narasitime.com/feed/",
  "https://cakrawalanews.top/feed/",
  "https://kampurui.com/feed/",
  "https://satulis.com/feed/",
  "https://monitorsultra.com/feed/",
  "https://faktasultra.id/feed/",
  "https://penaaktual.id/feed/",
  "https://domainpublik.id/feed/",
  "https://kendaripos.fajar.co.id/feed/",
  "https://sultra.antaranews.com/rss",
  "https://detiksultra.com/feed/",
  "https://mediasultra.com/feed/",
  "https://sultratop.com/feed/",
  "https://sultra.tribunnews.com/rss",
];

const DAFTAR_RSS_NASIONAL = [
  "https://www.inews.id/feed",
  "https://tvrinews.com/rss",
  "https://www.rri.co.id/rss",
  "https://jpnn.com/feed",
  "https://jurnas.com/rss",
  "https://www.beritasatu.com/rss",
  "https://suarapembaruan.com/feed",
  "https://rm.id/rss",
  "https://ipol.id/feed",
  "https://www.kompas.com/feed",
  "https://kumparan.com/feed",
  "https://nusantaratv.com/feed",
  "https://aktual.com/feed",
  "https://www.idntimes.com/feed",
  "https://www.antvklik.com/rss",
  "https://elshinta.com/rss",
  "https://www.inilah.com/feed",
  "https://neraca.co.id/feed",
  "https://koran-jakarta.com/rss",
  "https://www.tribunnews.com/rss",
  "https://mediaindonesia.com/feed",
  "https://wartaekonomi.co.id/feed",
  "https://rss.detik.com/",
  "https://photo.sindonews.com/rss",
  "https://harianterbit.com/feed",
  "https://www.viva.co.id/rss",
  "https://www.idxchannel.com/rss",
  "https://suarakarya.id/feed",
  "https://poskota.co/feed",
  "https://akurat.co/rss",
  "https://sinarharapan.id/feed",
  "https://www.cnbcindonesia.com/rss",
  "https://swa.co.id/feed",
  "https://wartakota.tribunnews.com/rss",
  "https://www.liputan6.com/rss",
  "https://okezone.com/rss",
  "https://investor.id/rss",
  "https://www.antaranews.com/rss/terkini.xml",
  "https://tirto.id/rss",
  "https://www.medcom.id/rss",
  "https://galapos.id/feed"
];

// Global cache for news data
let cachedNewsDataLokal: any[] = [];
let cachedNewsDataNasional: any[] = [];
let isScrapingLokal = false;
let isScrapingNasional = false;
let lastScrapeTimeLokal: Date | null = null;
let lastScrapeTimeNasional: Date | null = null;
let scrapingProgressLokal = { feedsProcessed: 0, totalFeeds: DAFTAR_RSS_LOKAL.length, status: 'idle' };
let scrapingProgressNasional = { feedsProcessed: 0, totalFeeds: DAFTAR_RSS_NASIONAL.length, status: 'idle' };

const parser = new Parser({
  headers: {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
  },
});

async function scrapeFullArticle(link: string, fallbackText: string = "") {
  try {
    const response = await axios.get(link, {
      headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36" },
      timeout: 10000,
    });
    
    if (response.status === 200) {
      const $ = cheerio.load(response.data);
      let contentDiv = $('div.entry-content');
      if (contentDiv.length === 0) contentDiv = $('article');
      
      let paragraphs: string[] = [];
      if (contentDiv.length > 0) {
        contentDiv.find('p').each((_, el) => {
          paragraphs.push($(el).text().trim());
        });
      } else {
        $('p').each((_, el) => {
          paragraphs.push($(el).text().trim());
        });
      }
      const scrapedText = paragraphs.join(" ").trim();
      if (scrapedText.length > 50) return scrapedText;
    }
  } catch (error) {
    // console.error(`Failed to scrape article text at ${link}`);
  }
  return fallbackText || "Isi berita tidak dapat diakses secara penuh.";
}

async function performScraping(type: 'lokal' | 'nasional' = 'lokal') {
  const isLokal = type === 'lokal';
  
  if (isLokal) {
    if (isScrapingLokal) return;
    isScrapingLokal = true;
    scrapingProgressLokal.status = 'scraping';
    scrapingProgressLokal.feedsProcessed = 0;
  } else {
    if (isScrapingNasional) return;
    isScrapingNasional = true;
    scrapingProgressNasional.status = 'scraping';
    scrapingProgressNasional.feedsProcessed = 0;
  }
  
  let tempResults: any[] = [];
  const daftarRSS = isLokal ? DAFTAR_RSS_LOKAL : DAFTAR_RSS_NASIONAL;
  let geminiRateLimited = false;
  
  try {
    for (const feedUrl of daftarRSS) {
      try {
        const feed = await parser.parseURL(feedUrl);
        
        for (const item of (feed.items || [])) {
          const judul = (item.title || "").toLowerCase();
          const link = item.link || "";
          const tanggal = item.pubDate || item.isoDate || "Tanpa Tanggal";
          
          if (!judul || !link) continue;

          // Check exceptions
          const ada_pengecualian = PENGECUALIAN.some((penc) => judul.includes(penc));
          if (ada_pengecualian) continue;

          // Check required keywords
          const kata_ditemukan = KATA_KUNCI.filter((kw) => judul.includes(kw));

          if (kata_ditemukan.length > 0) {
            const fallbackContent = item.contentSnippet || item.content || "";
            const isi_artikel_lengkap = await scrapeFullArticle(link, fallbackContent);
            
            const teks_analisis = `${item.title} ${isi_artikel_lengkap}`;
            let sentimen = analisis_sentimen_sederhana(teks_analisis);
            
            let strategy = "Pantau pergerakan sentimen dan pastikan informasi di masyarakat tetap faktual dan terkendali.";
            if (sentimen === "Positif") {
              strategy = "Amplifikasi capaian positif ini melalui kanal media sosial resmi untuk meningkatkan awareness publik.";
            } else if (sentimen === "Negatif") {
              strategy = "Siapkan rilis pers atau respons klarifikasi untuk memitigasi isu, serta pantau eskalasi percakapan di media sosial.";
            }
            
            if (ai && !geminiRateLimited) {
              try {
                const promptString = `Anda adalah Ahli Strategi Komunikasi Publik dan Humas (Public Relations) untuk Pemerintah Kabupaten Buton.
Analisis teks berita ${isLokal ? 'lokal' : 'nasional'} berikut:

Judul: ${item.title}
Isi berita: ${isi_artikel_lengkap.substring(0, 3000)}

Berdasarkan ilmu strategi komunikasi publik, berikan:
1. Sentimen berita secara keseluruhan (Positif/Negatif/Netral).
2. Rekomendasi strategi komunikasi publik yang SANGAT SPESIFIK dan UNIK merujuk langsung pada detail isi tajuk/berita. 
   - JANGAN gunakan kalimat template (seperti "Pantau terus perkembangannya", "Lakukan klarifikasi", "Amplifikasi capaian"). HARAM MENGGUNAKAN KALIMAT INI.
   - Susun saran eksekusi riil Humas. Contoh: Jika berita soal jalan rusak, sebutkan dinas PUPR harus turun & buat video on-the-spot. Jika soal prestasi, rancang ucapan tokoh lokal/media rilis.
   - Tetap singkat, maksimal 2 kalimat padat dan sangat relevan dengan konteks.`;

                const response = await ai.models.generateContent({
                  model: "gemini-2.5-flash",
                  contents: promptString,
                  config: {
                    temperature: 0.7,
                    responseMimeType: "application/json",
                    responseSchema: {
                      type: Type.OBJECT,
                      properties: {
                        sentiment: { type: Type.STRING, enum: ["Positif", "Negatif", "Netral"] },
                        strategy: { type: Type.STRING, description: "Rekomendasi taktis komunikasi publik spesifik berdasarkan entitas/masalah dalam berita (maks 2 kalimat)" }
                      },
                      required: ["sentiment", "strategy"]
                    }
                  }
                });
                if (response.text) {
                   const cleanText = response.text.replace(/```json/g, "").replace(/```/g, "").trim();
                   const parsed = JSON.parse(cleanText);
                   sentimen = parsed.sentiment || sentimen;
                   strategy = parsed.strategy || strategy;
                }
              } catch (e: any) {
                if (e?.status === 429 || e?.message?.includes("429") || e?.message?.includes("quota")) {
                  console.warn("Gemini API rate limit hit in this run, degrading gracefully to basic sentiment analysis.");
                  geminiRateLimited = true;
                }
              }
            }
            
            let source = feedUrl.replace("https://", "").replace("/feed/", "");
            
            tempResults.push({
              source: source,
              keywords_matched: kata_ditemukan.join(", "),
              title: item.title,
              date: tanggal,
              link: link,
              content: isi_artikel_lengkap.substring(0, 500) + (isi_artikel_lengkap.length > 500 ? "..." : ""), // Avoid sending huge payloads
              sentiment: sentimen,
              strategy: strategy,
            });
          }
        }
      } catch (feedError) {
        // console.warn(`Skipped parsing feed: ${feedUrl}`);
      }
      if (isLokal) {
        scrapingProgressLokal.feedsProcessed++;
      } else {
        scrapingProgressNasional.feedsProcessed++;
      }
    }
    
    if (isLokal) {
      cachedNewsDataLokal = tempResults;
      lastScrapeTimeLokal = new Date();
      scrapingProgressLokal.status = 'completed';
    } else {
      cachedNewsDataNasional = tempResults;
      lastScrapeTimeNasional = new Date();
      scrapingProgressNasional.status = 'completed';
    }
  } catch (err) {
    console.error("Scraping error:", err);
    if (isLokal) {
      scrapingProgressLokal.status = 'error';
    } else {
      scrapingProgressNasional.status = 'error';
    }
  } finally {
    if (isLokal) {
      isScrapingLokal = false;
    } else {
      isScrapingNasional = false;
    }
  }
}


async function startServer() {
  const app = express();
  const PORT = parseInt(process.env.PORT || '3000', 10);

  // Trigger initial scrape asynchronously
  performScraping('lokal');
  performScraping('nasional');

  app.get("/api/news", (req, res) => {
    const type = req.query.type === 'nasional' ? 'nasional' : 'lokal';
    
    if (type === 'lokal') {
      res.json({
        data: cachedNewsDataLokal,
        status: scrapingProgressLokal.status,
        progress: {
          processed: scrapingProgressLokal.feedsProcessed,
          total: scrapingProgressLokal.totalFeeds,
        },
        lastUpdated: lastScrapeTimeLokal
      });
    } else {
       res.json({
        data: cachedNewsDataNasional,
        status: scrapingProgressNasional.status,
        progress: {
          processed: scrapingProgressNasional.feedsProcessed,
          total: scrapingProgressNasional.totalFeeds,
        },
        lastUpdated: lastScrapeTimeNasional
      });
    }
  });

  app.post("/api/news/refresh", (req, res) => {
    const type = req.query.type === 'nasional' ? 'nasional' : 'lokal';
    
    if (type === 'lokal') {
      if (!isScrapingLokal) {
        performScraping('lokal');
        res.json({ message: "Scraping lokal started" });
      } else {
        res.status(409).json({ message: "Scraping lokal already in progress" });
      }
    } else {
      if (!isScrapingNasional) {
        performScraping('nasional');
        res.json({ message: "Scraping nasional started" });
      } else {
        res.status(409).json({ message: "Scraping nasional already in progress" });
      }
    }
  });

  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
