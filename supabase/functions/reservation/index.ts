import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

// Demandes de reservation du Millesime : enregistrement + SMS au bar et au client (Brevo).
// La cle Brevo vit uniquement dans les secrets Supabase (BREVO_API_KEY).

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const OBJETS = ["Réservation table", "Privatisation / événement", "Demande professionnelle (négoce)", "Question générale"];
const EMAIL_RE = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;
const BREVO = Deno.env.get("BREVO_API_KEY") ?? "";
const NUMERO_BAR = Deno.env.get("SMS_NUMERO_BAR") ?? "+33670109454";
const EXPEDITEUR = (Deno.env.get("SMS_EXPEDITEUR") ?? "LeMillesime").slice(0, 11);
const MAX_SMS_PAR_JOUR = 60;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
}

function normaliserTel(t: string): string | null {
  const brut = t.replace(/[\s.\-()]/g, "");
  if (!/^\+?\d{9,15}$/.test(brut)) return null;
  if (/^0\d{9}$/.test(brut)) return "+33" + brut.slice(1);
  if (/^33\d{9}$/.test(brut)) return "+" + brut;
  return brut.startsWith("+") ? brut : "+" + brut;
}
function telLisible(t: string) {
  const m = /^\+33(\d)(\d{2})(\d{2})(\d{2})(\d{2})$/.exec(t);
  return m ? `0${m[1]} ${m[2]} ${m[3]} ${m[4]} ${m[5]}` : t;
}
// Un SMS standard (160 caracteres) n'accepte pas tous les accents : on remplace ceux qui feraient doubler le prix.
function pourSms(s: string) {
  return s.replace(/[âä]/g, "a").replace(/[êë]/g, "e").replace(/[îï]/g, "i").replace(/[ôö]/g, "o").replace(/[ûü]/g, "u")
    .replace(/[ÂÄ]/g, "A").replace(/[ÊË]/g, "E").replace(/[ÎÏ]/g, "I").replace(/[ÔÖ]/g, "O").replace(/[ÛÜ]/g, "U")
    .replace(/ç/g, "c").replace(/œ/g, "oe").replace(/Œ/g, "OE").replace(/[’‘]/g, "'").replace(/[“”«»]/g, '"')
    .replace(/[–—]/g, "-").replace(/…/g, "...").replace(/ | /g, " ").replace(/[\r\n]+/g, " ");
}
function dateLisible(d: string) {
  return new Date(d + "T12:00:00Z").toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
}

async function envoyerSms(numero: string, texte: string, tag: string): Promise<{ ok: boolean; erreur?: string }> {
  if (!BREVO) return { ok: false, erreur: "cle_manquante" };
  try {
    const rep = await fetch("https://api.brevo.com/v3/transactionalSMS/sms", {
      method: "POST",
      headers: { "api-key": BREVO, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        type: "transactional", sender: EXPEDITEUR, recipient: numero.replace(/^\+/, ""),
        content: pourSms(texte).slice(0, 459), tag, unicodeEnabled: false,
      }),
    });
    if (rep.ok) return { ok: true };
    const d = await rep.json().catch(() => ({}));
    console.error("brevo sms", rep.status, JSON.stringify(d));
    return { ok: false, erreur: String(d?.code ?? rep.status) };
  } catch (e) {
    console.error("brevo sms", e instanceof Error ? e.message : e);
    return { ok: false, erreur: "reseau" };
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ ok: false, erreur: "methode" }, 405);
  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return json({ ok: false, erreur: "format" }, 400); }

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

  // ---------- SMS de test (administrateurs uniquement) ----------
  if (b.action === "test_sms") {
    const jwt = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    const { data: u } = await db.auth.getUser(jwt);
    if (!u?.user) return json({ ok: false, erreur: "connexion" }, 401);
    const { data: adm } = await db.from("admins").select("user_id").eq("user_id", u.user.id).maybeSingle();
    if (!adm) return json({ ok: false, erreur: "acces" }, 403);
    const dest = normaliserTel(String(b.numero ?? "")) ?? NUMERO_BAR;
    if (!/^\+33[67]\d{8}$/.test(dest)) return json({ ok: false, erreur: "numero" }, 400);
    const r = await envoyerSms(dest, "Le Millésime : SMS de test. Les SMS de réservation fonctionnent !", "test");
    return json({ ok: r.ok, erreur: r.erreur, numero: telLisible(dest) }, r.ok ? 200 : 502);
  }

  // ---------- Nouvelle demande de réservation (public) ----------
  if (b["bot-field"]) return json({ ok: true }); // robot : on ne dit rien
  const nom = String(b.nom ?? "").trim().slice(0, 100);
  const email = String(b.email ?? "").trim().toLowerCase().slice(0, 200);
  const telephone = normaliserTel(String(b.telephone ?? ""));
  const objet = OBJETS.includes(String(b.objet)) ? String(b.objet) : "Question générale";
  const date = String(b.date ?? "").trim();
  const heure = String(b.heure ?? "").trim();
  const personnes = Math.round(Number(b.personnes));
  const commentaire = String(b.commentaire ?? "").trim().slice(0, 1500);

  if (!nom) return json({ ok: false, erreur: "nom" }, 400);
  if (!EMAIL_RE.test(email)) return json({ ok: false, erreur: "email" }, 400);
  if (!telephone) return json({ ok: false, erreur: "telephone" }, 400);
  if (!(personnes >= 1 && personnes <= 300)) return json({ ok: false, erreur: "personnes" }, 400);
  const avecCreneau = objet === "Réservation table" || objet === "Privatisation / événement";
  if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) return json({ ok: false, erreur: "date" }, 400);
  if (heure && !/^([01]\d|2[0-3]):[0-5]\d$/.test(heure)) return json({ ok: false, erreur: "heure" }, 400);
  if (avecCreneau && (!date || !heure)) return json({ ok: false, erreur: "creneau" }, 400);
  if (date) {
    const j = new Date(date + "T23:59:59Z").getTime();
    if (j < Date.now() - 86400000 || j > Date.now() + 400 * 86400000) return json({ ok: false, erreur: "date" }, 400);
  }

  const ligne: Record<string, unknown> = {
    nom, email, telephone, objet, date_souhaitee: date || null, personnes, message: commentaire, heure: heure || null,
  };
  let { error } = await db.from("demandes").insert(ligne);
  if (error && /heure/.test(String(error.message))) {
    // Colonne « heure » pas encore installee : on la garde dans le message
    delete ligne.heure;
    ligne.message = (heure ? `Heure souhaitée : ${heure}\n` : "") + commentaire;
    ({ error } = await db.from("demandes").insert(ligne));
  }
  if (error) { console.error("demande", error.message); return json({ ok: false, erreur: "serveur" }, 500); }

  // Garde-fous anti-abus : plafond quotidien, et un seul SMS client par numero et par jour
  const depuis = new Date(Date.now() - 86400000).toISOString();
  const { count: total } = await db.from("demandes").select("id", { count: "exact", head: true }).gte("created_at", depuis);
  const { count: memeTel } = await db.from("demandes").select("id", { count: "exact", head: true }).gte("created_at", depuis).eq("telephone", telephone);
  const smsAutorises = (total ?? 0) <= MAX_SMS_PAR_JOUR;

  const creneau = date ? `${dateLisible(date)}${heure ? " à " + heure.replace(":", "h") : ""}` : "";
  const prenom = nom.split(/\s+/)[0];
  const detail = [
    `${objet === "Réservation table" ? "Nouvelle résa" : objet} : ${nom}`,
    `${personnes} pers.`,
    creneau,
    `Tél ${telLisible(telephone)}`,
    commentaire ? `Pref : ${commentaire.slice(0, 160)}` : "",
  ].filter(Boolean).join(" - ");

  let smsBar = { ok: false } as { ok: boolean; erreur?: string };
  let smsClient = { ok: false } as { ok: boolean; erreur?: string };
  if (smsAutorises) {
    smsBar = await envoyerSms(NUMERO_BAR, `Le Millésime - ${detail}`, "reservation-bar");
    // Le client ne recoit un SMS que sur un mobile francais, une fois par jour maximum
    if (/^\+33[67]\d{8}$/.test(telephone) && (memeTel ?? 0) <= 1) {
      const texte = objet === "Réservation table" || objet === "Privatisation / événement"
        ? `Le Millésime : bonjour ${prenom}, votre demande pour ${personnes} pers. le ${creneau} est bien reçue. Nous vous confirmons très vite. 06 70 10 94 54`
        : `Le Millésime : bonjour ${prenom}, votre demande est bien reçue. Nous vous répondons très vite. 06 70 10 94 54`;
      smsClient = await envoyerSms(telephone, texte, "reservation-client");
    }
  }
  return json({ ok: true, sms_bar: smsBar.ok, sms_client: smsClient.ok });
});
