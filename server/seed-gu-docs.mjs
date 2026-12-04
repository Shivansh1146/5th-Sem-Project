/**
 * seed-gu-docs.mjs
 * Directly inserts Galgotias University documents into the AcadIQ database
 * and indexes them for RAG retrieval.
 * Run: node server/seed-gu-docs.mjs
 */
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DB_PATH = path.join(__dirname, "data", "database.json");
const GU_DOCS_DIR = path.join(__dirname, "gu-docs");
const UPLOADS_DIR = path.join(__dirname, "uploads");

// ── helpers ────────────────────────────────────────────────────────────────
function loadDb() {
  return JSON.parse(fs.readFileSync(DB_PATH, "utf8"));
}
function saveDb(db) {
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2));
}

function tokenize(text) {
  const stopwords = new Set([
    "a",
    "an",
    "the",
    "and",
    "or",
    "but",
    "in",
    "on",
    "at",
    "to",
    "for",
    "of",
    "with",
    "by",
    "from",
    "as",
    "is",
    "are",
    "was",
    "were",
    "be",
    "been",
    "being",
    "have",
    "has",
    "had",
    "do",
    "does",
    "did",
    "will",
    "would",
    "could",
    "should",
    "may",
    "might",
    "shall",
    "can",
    "this",
    "that",
    "these",
    "those",
    "it",
    "its",
    "they",
    "them",
    "their",
    "we",
    "our",
    "you",
    "your",
    "he",
    "she",
    "him",
    "her",
    "his",
    "hers",
  ]);
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 2 && !stopwords.has(w));
}

function buildTfIdf(chunks) {
  const df = {};
  for (const c of chunks) {
    const words = new Set(tokenize(c.text));
    for (const w of words) df[w] = (df[w] || 0) + 1;
  }
  const N = chunks.length;
  return chunks.map((c) => {
    const tokens = tokenize(c.text);
    const tf = {};
    for (const t of tokens) tf[t] = (tf[t] || 0) + 1;
    const tfidf = {};
    for (const [w, freq] of Object.entries(tf)) {
      tfidf[w] =
        (freq / tokens.length) * Math.log((N + 1) / ((df[w] || 0) + 1));
    }
    return { ...c, tfidf, tokens };
  });
}

function chunkText(text, chunkSize = 750, overlap = 150) {
  const chunks = [];
  let start = 0;
  while (start < text.length) {
    const end = Math.min(start + chunkSize, text.length);
    chunks.push(text.slice(start, end).trim());
    if (end === text.length) break;
    start += chunkSize - overlap;
  }
  return chunks;
}

// ── main ───────────────────────────────────────────────────────────────────
const db = loadDb();

// Find admin user
const admin = db.users.find((u) => u.role === "admin");
if (!admin) {
  console.error("No admin user found in DB");
  process.exit(1);
}

// Ensure arrays exist
db.documents = db.documents || [];
db.chunks = db.chunks || [];

// Ensure uploads dir exists
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

// Server schema: name, category, department, semester, pages[], extractedText
const guDocs = [
  {
    file: "galgotias_university_overview.txt",
    name: "Galgotias_University_Official_Overview.txt",
    category: "University Info",
    department: "All Departments",
    semester: null,
  },
  {
    file: "galgotias_official_latest_updates_2027.txt",
    name: "Galgotias_Official_Latest_Updates_2027.txt",
    category: "Official Updates",
    department: "All Departments",
    semester: null,
  },
  {
    file: "galgotias_programs_fees_admission.txt",
    name: "Galgotias_Programs_Fees_Admission_Guide.txt",
    category: "Admissions",
    department: "All Departments",
    semester: null,
  },
  {
    file: "galgotias_academic_rules_examination.txt",
    name: "Galgotias_Academic_Rules_Examination_Grading.txt",
    category: "Exam Rules",
    department: "All Departments",
    semester: null,
  },
  {
    file: "galgotias_placements_campus_life.txt",
    name: "Galgotias_Placements_Campus_Life.txt",
    category: "Placements",
    department: "All Departments",
    semester: null,
  },
  {
    file: "galgotias_postgrad_law_pharmacy_fees.txt",
    name: "Galgotias_Postgrad_Law_Pharmacy_Fees.txt",
    category: "Fee Policy",
    department: "All Departments",
    semester: null,
  },
  {
    file: "galgotias_library_transport_hostel_antiragging.txt",
    name: "Galgotias_Library_Transport_Hostel_AntiRagging.txt",
    category: "Campus Services",
    department: "All Departments",
    semester: null,
  },
  {
    file: "galgotias_phd_research_fellowships.txt",
    name: "Galgotias_PhD_Research_Fellowships.txt",
    category: "Research & Ph.D.",
    department: "All Departments",
    semester: null,
  },
  {
    file: "galgotias_refund_loan_grievance_medical.txt",
    name: "Galgotias_Refund_Loan_Grievance_Medical.txt",
    category: "Student Support",
    department: "All Departments",
    semester: null,
  },
];

// Keep ONLY Galgotias University Greater Noida official documents (replace all existing docs)
db.documents = [];
delete db.chunks;

let added = 0;
let skipped = 0;

for (const docMeta of guDocs) {
  const srcPath = path.join(GU_DOCS_DIR, docMeta.file);
  if (!fs.existsSync(srcPath)) {
    console.warn(`⚠ File not found: ${srcPath}`);
    continue;
  }

  // Check if already indexed
  const alreadyExists = db.documents.some((d) => d.name === docMeta.name);
  if (alreadyExists) {
    console.log(`⏭  Already indexed: ${docMeta.name}`);
    skipped++;
    continue;
  }

  // Copy to uploads
  const destName = `gu-${Date.now()}-${docMeta.file}`;
  const destPath = path.join(UPLOADS_DIR, destName);
  fs.copyFileSync(srcPath, destPath);

  const content = fs.readFileSync(srcPath, "utf8").trim();
  const docId = `doc-${crypto.randomBytes(8).toString("hex")}`;
  const now = new Date().toISOString();

  // Split content into logical pages (~1800 chars each on paragraph boundaries) for clean page citations
  const paragraphs = content.split(/\n{2,}/);
  const pages = [];
  let current = "";
  for (const p of paragraphs) {
    if (current && current.length + p.length > 1800) {
      pages.push({ num: pages.length + 1, text: current.trim() });
      current = p;
    } else {
      current = current ? `${current}\n\n${p}` : p;
    }
  }
  if (current.trim()) {
    pages.push({ num: pages.length + 1, text: current.trim() });
  }

  // Create document record matching server/index.js schema
  const doc = {
    id: docId,
    name: docMeta.name,
    category: docMeta.category,
    department: docMeta.department,
    ...(docMeta.semester ? { semester: docMeta.semester } : {}),
    uploadDate: now,
    size: fs.statSync(srcPath).size,
    status: "indexed",
    pageCount: pages.length,
    uploadedBy: admin.id,
    filePath: destPath,
    extractedText: content,
    pages,
  };

  db.documents.push(doc);

  console.log(
    `✅ Indexed: "${docMeta.name}" (${pages.length} pages, ${doc.size} bytes)`
  );
  added++;
}

saveDb(db);
console.log(
  `\n🎉 Done! Added: ${added} documents, Skipped (already exist): ${skipped}`
);
console.log(`📚 Total documents in DB: ${db.documents.length}`);
