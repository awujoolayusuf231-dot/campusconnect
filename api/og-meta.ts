interface VercelRequest {
  method?: string;
  query: Record<string, string | string[] | undefined>;
  headers: Record<string, string | string[] | undefined>;
}

interface VercelResponse {
  setHeader(name: string, value: string): void;
  status(code: number): VercelResponse;
  send(body: string): VercelResponse;
}

const imageByKind: Record<string, string> = {
  profile: "/og/campusconnect-home.png",
  opportunity: "/og/campusconnect-opportunity.png",
  "study-note": "/og/campusconnect-notes.png",
  quiz: "/og/campusconnect-quiz.png",
  competition: "/og/campusconnect-competition.png",
};

const pathByKind: Record<string, string> = {
  profile: "share/profile",
  opportunity: "opportunities",
  "study-note": "notes",
  quiz: "quiz",
  competition: "competitions",
};

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function escapeHtml(value: string): string {
  const replacements: Record<string, string> = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    "\"": "&quot;",
    "'": "&#39;",
  };
  return value.replace(/[&<>"']/g, (character) => replacements[character] ?? character);
}

function document(title: string, description: string, url: string, image: string): string {
  const safeTitle = escapeHtml(title);
  const safeDescription = escapeHtml(description);
  const safeUrl = escapeHtml(url);
  const safeImage = escapeHtml(image);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${safeTitle}</title><meta name="description" content="${safeDescription}"><meta name="robots" content="index,follow"><link rel="canonical" href="${safeUrl}"><meta property="og:type" content="article"><meta property="og:site_name" content="CampusConnect"><meta property="og:title" content="${safeTitle}"><meta property="og:description" content="${safeDescription}"><meta property="og:url" content="${safeUrl}"><meta property="og:image" content="${safeImage}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${safeTitle}"><meta name="twitter:description" content="${safeDescription}"><meta name="twitter:image" content="${safeImage}"></head><body><main><h1>${safeTitle}</h1><p>${safeDescription}</p><p><a href="${safeUrl}">Open this CampusConnect preview</a></p></main></body></html>`;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=600");
  res.setHeader("X-Content-Type-Options", "nosniff");

  if (req.method !== "GET") return res.status(405).send("Method not allowed.");

  const kind = first(req.query.type);
  const identifier = first(req.query.identifier);
  const imagePath = kind ? imageByKind[kind] : undefined;
  const sharePath = kind ? pathByKind[kind] : undefined;
  if (!kind || !identifier || !imagePath || !sharePath || identifier.length > 150 || /[\u0000-\u001f]/.test(identifier)) {
    return res.status(400).send("Invalid share preview.");
  }

  const hostHeader = first(req.headers["x-forwarded-host"]) ?? first(req.headers.host) ?? "";
  const safeHost = /^(campus-connect\.online|[a-z0-9-]+\.vercel\.app)$/i.test(hostHeader)
    ? hostHeader
    : "campus-connect.online";
  const origin = `https://${safeHost}`;
  const shareUrl = `${origin}/${sharePath}/${encodeURIComponent(identifier)}`;
  const supabaseUrl = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_ANON_KEY ?? process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (!supabaseUrl || !supabaseKey) {
    console.error("Public share previews are missing Supabase public API configuration.");
    return res.status(503).send("Share preview is temporarily unavailable.");
  }

  try {
    const response = await fetch(`${supabaseUrl.replace(/\/$/, "")}/rest/v1/rpc/get_public_share_preview`, {
      method: "POST",
      headers: {
        apikey: supabaseKey,
        Authorization: `Bearer ${supabaseKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ p_type: kind, p_identifier: identifier }),
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) {
      console.error("Supabase rejected a public share preview request.", response.status);
      return res.status(503).send("Share preview is temporarily unavailable.");
    }
    const preview: unknown = await response.json();
    if (typeof preview !== "object" || preview === null || !("title" in preview) || typeof preview.title !== "string") {
      return res.status(404).send("This content is not available.");
    }

    const description = "description" in preview && typeof preview.description === "string"
      ? preview.description.slice(0, 300)
      : "A public read-only preview from CampusConnect.";
    return res.status(200).send(document(
      `${preview.title.slice(0, 150)} — CampusConnect`,
      description,
      shareUrl,
      `${origin}${imagePath}`,
    ));
  } catch (error) {
    console.error("Could not load a public share preview.", error);
    return res.status(503).send("Share preview is temporarily unavailable.");
  }
}
