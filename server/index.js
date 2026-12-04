import bcrypt from "bcryptjs";
import cors from "cors";
import express from "express";
import jwt from "jsonwebtoken";
import mammoth from "mammoth";
import multer from "multer";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { MongoClient } from "mongodb";
import { PDFParse } from "pdf-parse";
import { z } from "zod";

try {
  process.loadEnvFile?.(path.resolve(".env"));
} catch {
  // .env file is optional when environment variables are provided externally
}

const app = express();
const PORT = Number(process.env.PORT || 8000);
const JWT_SECRET =
  process.env.JWT_SECRET || "acadiq-development-secret-change-me";
const DATA_DIR = path.resolve(process.env.DATA_DIR || "server/data");
const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR || "server/uploads");
const DATA_FILE = path.join(DATA_DIR, "database.json");

await fs.mkdir(DATA_DIR, { recursive: true });
await fs.mkdir(UPLOAD_DIR, { recursive: true });

app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: "2mb" }));

const id = (prefix) => `${prefix}-${crypto.randomBytes(8).toString("hex")}`;
const now = () => new Date().toISOString();

let mongoCollection = null;
if (process.env.MONGODB_URI) {
  const client = new MongoClient(process.env.MONGODB_URI);
  await client.connect();
  mongoCollection = client.db(process.env.MONGODB_DB || "acadiq").collection("state");
  console.log("Connected to MongoDB persistence");
}

let writeQueue = Promise.resolve();
function saveDb(nextDb) {
  writeQueue = writeQueue.then(async () => {
    if (mongoCollection) {
      await mongoCollection.replaceOne(
        { _id: "acadiq_db" },
        { _id: "acadiq_db", ...nextDb },
        { upsert: true }
      );
      return;
    }
    await fs.writeFile(DATA_FILE, JSON.stringify(nextDb, null, 2), "utf8");
  });
  return writeQueue;
}

async function loadDb() {
  try {
    const parsed = mongoCollection
      ? await mongoCollection.findOne({ _id: "acadiq_db" })
      : JSON.parse(await fs.readFile(DATA_FILE, "utf8"));
    if (!parsed) throw new Error("Empty DB");
    return {
      users: parsed.users || [],
      chats: parsed.chats || [],
      messages: parsed.messages || [],
      documents: parsed.documents || [],
      feedback: parsed.feedback || [],
      queries: parsed.queries || [],
    };
  } catch {
    const password = await bcrypt.hash("password123", 10);
    const guSeedSpecs = [
      {
        file: "galgotias_university_overview.txt",
        name: "Galgotias_University_Official_Overview.txt",
        category: "University Info",
      },
      {
        file: "galgotias_official_latest_updates_2027.txt",
        name: "Galgotias_Official_Latest_Updates_2027.txt",
        category: "Official Updates",
      },
      {
        file: "galgotias_programs_fees_admission.txt",
        name: "Galgotias_Programs_Fees_Admission_Guide.txt",
        category: "Admissions",
      },
      {
        file: "galgotias_academic_rules_examination.txt",
        name: "Galgotias_Academic_Rules_Examination_Grading.txt",
        category: "Exam Rules",
      },
      {
        file: "galgotias_placements_campus_life.txt",
        name: "Galgotias_Placements_Campus_Life.txt",
        category: "Placements",
      },
      {
        file: "galgotias_postgrad_law_pharmacy_fees.txt",
        name: "Galgotias_Postgrad_Law_Pharmacy_Fees.txt",
        category: "Fee Policy",
      },
      {
        file: "galgotias_library_transport_hostel_antiragging.txt",
        name: "Galgotias_Library_Transport_Hostel_AntiRagging.txt",
        category: "Campus Services",
      },
      {
        file: "galgotias_phd_research_fellowships.txt",
        name: "Galgotias_PhD_Research_Fellowships.txt",
        category: "Research & Ph.D.",
      },
      {
        file: "galgotias_refund_loan_grievance_medical.txt",
        name: "Galgotias_Refund_Loan_Grievance_Medical.txt",
        category: "Student Support",
      },
    ];

    const seededDocs = [];
    for (const spec of guSeedSpecs) {
      const docPath = path.resolve("server/gu-docs", spec.file);
      try {
        const raw = (await fs.readFile(docPath, "utf8")).trim();
        const stat = await fs.stat(docPath);
        const paragraphs = raw.split(/\n{2,}/);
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
        seededDocs.push({
          id: id("doc"),
          name: spec.name,
          category: spec.category,
          department: "All Departments",
          uploadDate: now(),
          size: stat.size,
          status: "indexed",
          pageCount: pages.length,
          uploadedBy: "user-admin",
          filePath: docPath,
          extractedText: raw,
          pages,
        });
      } catch {
        // Optional seed file
      }
    }

    const seed = {
      users: [
        {
          id: "user-student",
          name: "Alex Johnson",
          email: "student@acadiq.edu",
          role: "student",
          department: "Computer Science",
          semester: 5,
          notificationsEnabled: true,
          createdAt: now(),
          passwordHash: password,
        },
        {
          id: "user-admin",
          name: "Dr. Sarah Mitchell",
          email: "admin@acadiq.edu",
          role: "admin",
          department: "Administration",
          notificationsEnabled: true,
          createdAt: now(),
          passwordHash: password,
        },
      ],
      chats: [],
      messages: [],
      documents: seededDocs,
      feedback: [],
      queries: [],
    };
    await saveDb(seed);
    return seed;
  }
}

let db = await loadDb();

function publicUser(u) {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    department: u.department,
    semester: u.semester,
    notificationsEnabled: u.notificationsEnabled ?? true,
    createdAt: u.createdAt,
    avatarUrl: u.avatarUrl,
  };
}

function publicDoc(doc) {
  const { extractedText, filePath, pages, ...rest } = doc;
  return rest;
}

function sign(u) {
  return jwt.sign({ sub: u.id, role: u.role }, JWT_SECRET, { expiresIn: "7d" });
}

function error(res, status, message, code = "BAD_REQUEST") {
  return res.status(status).json({ message, code, status });
}

function auth(req, res, next) {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) {
    return error(res, 401, "Authentication required", "UNAUTHORIZED");
  }
  try {
    const payload = jwt.verify(header.slice(7), JWT_SECRET);
    const user = db.users.find((u) => u.id === payload.sub);
    if (!user) throw new Error("User not found");
    req.user = user;
    next();
  } catch {
    return error(res, 401, "Invalid or expired token", "UNAUTHORIZED");
  }
}

function admin(req, res, next) {
  if (req.user.role !== "admin") {
    return error(res, 403, "Administrator access required", "FORBIDDEN");
  }
  next();
}

// ─── Health ───────────────────────────────────────────────────────────────────

app.get("/api/v1/health", (_req, res) =>
  res.json({ status: "ok", service: "AcadIQ API", timestamp: now() })
);

// ─── Auth ─────────────────────────────────────────────────────────────────────

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  role: z.enum(["student", "admin"]).optional(),
});

app.post("/api/v1/auth/signup", async (req, res) => {
  const schema = z.object({
    name: z.string().trim().min(2),
    email: z.string().email(),
    password: z.string().min(6),
    role: z.enum(["student", "admin"]),
    department: z.string().trim().optional(),
    semester: z.coerce.number().int().min(1).max(12).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return error(res, 400, parsed.error.issues[0].message, "VALIDATION_ERROR");
  }
  const { name, email, password, role, department, semester } = parsed.data;
  if (db.users.some((u) => u.email.toLowerCase() === email.toLowerCase())) {
    return error(res, 409, "Email already registered", "EMAIL_EXISTS");
  }
  const user = {
    id: id("user"),
    name,
    email: email.toLowerCase(),
    role,
    department:
      department || (role === "admin" ? "Administration" : "Computer Science"),
    semester,
    notificationsEnabled: true,
    createdAt: now(),
    passwordHash: await bcrypt.hash(password, 10),
  };
  db.users.push(user);
  await saveDb(db);
  res.status(201).json({ user: publicUser(user), token: sign(user) });
});

app.post("/api/v1/auth/login", async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    return error(res, 400, parsed.error.issues[0].message, "VALIDATION_ERROR");
  }
  const { email, password, role } = parsed.data;
  const user = db.users.find(
    (u) => u.email.toLowerCase() === email.toLowerCase()
  );
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    return error(res, 401, "Invalid email or password", "INVALID_CREDENTIALS");
  }
  if (role && user.role !== role) {
    return error(
      res,
      403,
      `This account is registered as ${user.role}. Please select the ${user.role} role to sign in.`,
      "ROLE_MISMATCH"
    );
  }
  res.json({ user: publicUser(user), token: sign(user) });
});

app.post("/api/v1/auth/reset-password", async (req, res) => {
  const schema = z.object({
    email: z.string().email(),
    newPassword: z.string().min(6),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return error(res, 400, parsed.error.issues[0].message, "VALIDATION_ERROR");
  }
  const user = db.users.find(
    (u) => u.email.toLowerCase() === parsed.data.email.toLowerCase()
  );
  if (!user) {
    return error(res, 404, "No account found with that email", "NOT_FOUND");
  }
  user.passwordHash = await bcrypt.hash(parsed.data.newPassword, 10);
  await saveDb(db);
  res.json({ success: true, message: "Password updated successfully" });
});

app.use("/api/v1", auth);

app.get("/api/v1/auth/me", (req, res) => {
  res.json({ user: publicUser(req.user) });
});

app.patch("/api/v1/auth/profile", async (req, res) => {
  const schema = z.object({
    name: z.string().trim().min(2).max(100).optional(),
    email: z.string().email().optional(),
    department: z.string().trim().max(100).optional(),
    semester: z.coerce.number().int().min(1).max(12).optional(),
    notificationsEnabled: z.boolean().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return error(res, 400, parsed.error.issues[0].message, "VALIDATION_ERROR");
  }

  const updates = parsed.data;
  if (updates.email) {
    const normalizedEmail = updates.email.toLowerCase();
    const conflict = db.users.find(
      (u) => u.id !== req.user.id && u.email.toLowerCase() === normalizedEmail
    );
    if (conflict) {
      return error(res, 409, "Email already in use", "EMAIL_EXISTS");
    }
    req.user.email = normalizedEmail;
  }
  if (updates.name !== undefined) req.user.name = updates.name;
  if (updates.department !== undefined)
    req.user.department = updates.department;
  if (updates.semester !== undefined) req.user.semester = updates.semester;
  if (updates.notificationsEnabled !== undefined) {
    req.user.notificationsEnabled = updates.notificationsEnabled;
  }

  await saveDb(db);
  res.json({ user: publicUser(req.user) });
});

// ─── Chats ────────────────────────────────────────────────────────────────────

app.get("/api/v1/suggestions", (req, res) => {
  const indexedDocs = db.documents.filter((d) => d.status === "indexed");
  const suggestions = [];
  const seen = new Set();
  const add = (q) => {
    if (!seen.has(q) && suggestions.length < 8) {
      seen.add(q);
      suggestions.push(q);
    }
  };

  for (const doc of indexedDocs) {
    const n = doc.name.toLowerCase();
    if (n.includes("overview")) {
      add("What is the NAAC grade and NIRF ranking of Galgotias University?");
    } else if (n.includes("latest_updates")) {
      add("What are the latest 2026–2027 admissions updates for Galgotias University?");
    } else if (n.includes("programs_fees")) {
      add("What is the B.Tech, BCA, and MBA fee structure at Galgotias University?");
    } else if (n.includes("postgrad_law_pharmacy")) {
      add("What is the fee for MCA, M.Tech, B.A. LL.B., and B.Pharm?");
    } else if (n.includes("academic_rules")) {
      add("What is the 75% attendance rule and passing criteria at Galgotias University?");
      add("How is the 10-point grading system and CGPA calculated?");
    } else if (n.includes("placements")) {
      add("What are the placement packages and top recruiters at Galgotias University?");
    } else if (n.includes("library_transport")) {
      add("What are the library timings, hostel fees, and transport bus fees?");
    } else {
      const cleanName = doc.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ");
      add(`What are the key details in ${cleanName}?`);
    }
  }

  res.json({ suggestions });
});

app.get("/api/v1/chats", async (req, res) => {
  const chats = db.chats
    .filter((c) => c.userId === req.user.id)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  res.json(
    chats.map((c) => {
      const messages = db.messages
        .filter((m) => m.chatId === c.id)
        .sort((a, b) => a.timestamp.localeCompare(b.timestamp));
      return {
        id: c.id,
        title: c.title,
        lastMessage: messages.at(-1)?.content || "",
        createdAt: c.createdAt,
        updatedAt: c.updatedAt,
      };
    })
  );
});

app.post("/api/v1/chats", async (req, res) => {
  const title =
    typeof req.body?.title === "string" && req.body.title.trim()
      ? req.body.title.trim().slice(0, 100)
      : "New Chat";
  const c = {
    id: id("chat"),
    title,
    userId: req.user.id,
    createdAt: now(),
    updatedAt: now(),
  };
  db.chats.push(c);
  await saveDb(db);
  res.status(201).json({ ...c, messages: [] });
});

app.delete("/api/v1/chats", async (req, res) => {
  const userChatIds = new Set(
    db.chats.filter((c) => c.userId === req.user.id).map((c) => c.id)
  );
  db.chats = db.chats.filter((c) => c.userId !== req.user.id);
  db.messages = db.messages.filter((m) => !userChatIds.has(m.chatId));
  await saveDb(db);
  res.status(204).send();
});

app.get("/api/v1/chats/:chatId", async (req, res) => {
  const c = db.chats.find(
    (x) => x.id === req.params.chatId && x.userId === req.user.id
  );
  if (!c) return error(res, 404, "Chat not found", "NOT_FOUND");
  const messages = db.messages
    .filter((m) => m.chatId === c.id)
    .sort((a, b) => a.timestamp.localeCompare(b.timestamp));
  res.json({ ...c, messages });
});

app.patch("/api/v1/chats/:chatId", async (req, res) => {
  const c = db.chats.find(
    (x) => x.id === req.params.chatId && x.userId === req.user.id
  );
  if (!c) return error(res, 404, "Chat not found", "NOT_FOUND");
  if (typeof req.body.title === "string" && req.body.title.trim()) {
    c.title = req.body.title.trim().slice(0, 100);
  }
  c.updatedAt = now();
  await saveDb(db);
  res.json({ success: true });
});

app.delete("/api/v1/chats/:chatId", async (req, res) => {
  const c = db.chats.find(
    (x) => x.id === req.params.chatId && x.userId === req.user.id
  );
  if (!c) return error(res, 404, "Chat not found", "NOT_FOUND");
  db.chats = db.chats.filter((x) => x.id !== c.id);
  db.messages = db.messages.filter((m) => m.chatId !== c.id);
  await saveDb(db);
  res.status(204).send();
});

// ─── Document Extraction & RAG Search ─────────────────────────────────────────

const STOPWORDS = new Set([
  "the",
  "is",
  "at",
  "which",
  "on",
  "for",
  "and",
  "are",
  "was",
  "were",
  "what",
  "when",
  "where",
  "who",
  "how",
  "why",
  "can",
  "does",
  "did",
  "will",
  "with",
  "from",
  "that",
  "this",
  "have",
  "has",
  "had",
  "into",
  "about",
  "per",
  "any",
  "all",
  "not",
  "but",
  "you",
  "your",
  "our",
  "their",
  "them",
  "there",
  "here",
  "should",
  "must",
  "may",
  "might",
  "could",
  "would",
]);

async function extractDocumentContent(filePath, originalName) {
  const ext = path.extname(originalName).toLowerCase();
  if (ext === ".txt") {
    const raw = await fs.readFile(filePath, "utf8");
    const pages = paginateText(raw, 2500);
    return { extractedText: raw, pages, pageCount: pages.length };
  }
  if (ext === ".pdf") {
    const buffer = await fs.readFile(filePath);
    const parser = new PDFParse({ data: buffer });
    try {
      const textResult = await parser.getText();
      const pages = (textResult.pages || [])
        .map((p) => ({ num: p.num, text: (p.text || "").trim() }))
        .filter((p) => p.text.length > 0);
      const extractedText =
        textResult.text || pages.map((p) => p.text).join("\n\n");
      const pageCount = textResult.total || pages.length || 1;
      return {
        extractedText,
        pages: pages.length ? pages : [{ num: 1, text: extractedText }],
        pageCount,
      };
    } finally {
      await parser.destroy();
    }
  }
  if (ext === ".docx") {
    const result = await mammoth.extractRawText({ path: filePath });
    const raw = result.value || "";
    const pages = paginateText(raw, 2500);
    return { extractedText: raw, pages, pageCount: pages.length };
  }
  throw new Error("Unsupported file type");
}

function paginateText(text, charsPerPage = 2500) {
  const clean = text.replace(/\r/g, "").trim();
  if (!clean) return [{ num: 1, text: "" }];
  const pages = [];
  for (let i = 0; i < clean.length; i += charsPerPage) {
    pages.push({
      num: pages.length + 1,
      text: clean.slice(i, i + charsPerPage).trim(),
    });
  }
  return pages;
}

function chunkText(text, size = 750, overlap = 150) {
  const clean = text
    .replace(/\r/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (!clean) return [];
  const chunks = [];
  let start = 0;
  while (start < clean.length) {
    const end = Math.min(clean.length, start + size);
    chunks.push(clean.slice(start, end));
    if (end >= clean.length) break;
    start = Math.max(start + 1, end - overlap);
  }
  return chunks;
}

function tokenize(text) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9%\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 1 && !STOPWORDS.has(w));
}

const PROGRAM_PATTERNS = {
  mba: /\bMBA\b/i,
  mca: /\bMCA\b/i,
  bba: /\bBBA\b/i,
  bca: /\bBCA\b/i,
  btech: /\bB\.?\s*TECH\b|\bBTECH\b/i,
};

function isFeeQuery(query) {
  return /\b(fee|fees|tuition|cost|charges|hostel|mess|scholarship|waiver|per annum|per year)\b/i.test(
    query
  );
}

function isLatestOfficialQuery(query) {
  return /\b(latest|current|recent|official|update|admissions\s*open|placement\s*highlights?)\b/i.test(
    query
  );
}

function getAskedPrograms(query) {
  const asked = [];
  for (const [name, pattern] of Object.entries(PROGRAM_PATTERNS)) {
    if (pattern.test(query)) asked.push(name);
  }
  return asked;
}

function extractFeeLinesForProgram(text, programName) {
  const pattern = PROGRAM_PATTERNS[programName];
  if (!pattern) return [];

  const headingRegex = new RegExp(
    `\\n\\d+\\.\\s+[^\\n]*${pattern.source}[^\\n]*\\n([\\s\\S]*?)(?=\\n\\d+\\.\\s|\\n[A-Z][A-Z\\s]{5,}\\n|$)`,
    "i"
  );

  const match = text.match(headingRegex);
  if (!match) return [];
  const block = `${match[0]}\n${match[1]}`;

  return block
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .filter(
      (l) =>
        /₹|fee|fees|tuition|per annum|per year|examination/i.test(l) &&
        !/^source:/i.test(l)
    )
    .slice(0, 4);
}

function findMatchedPhrase(chunk, queryTokens) {
  const sentences = chunk.split(/(?<=[.!?])\s+/);
  let bestSentence = sentences[0] || chunk;
  let bestHits = -1;
  for (const s of sentences) {
    const lower = s.toLowerCase();
    let hits = 0;
    for (const tok of queryTokens) {
      if (lower.includes(tok)) hits++;
    }
    if (hits > bestHits) {
      bestHits = hits;
      bestSentence = s;
    }
  }
  const trimmed = bestSentence.trim();
  if (trimmed.length <= 90) return trimmed;
  return trimmed.slice(0, 90).trim();
}

function searchDocuments(query, filters = {}) {
  const qTokens = Array.from(new Set(tokenize(query)));
  const feeQuery = isFeeQuery(query);
  const askedPrograms = getAskedPrograms(query);
  const latestOfficialQuery = isLatestOfficialQuery(query);
  const qAll = qTokens.length
    ? qTokens
    : query
        .toLowerCase()
        .split(/\s+/)
        .filter((w) => w.length > 1);

  const selected = db.documents.filter((d) => {
    if (d.status !== "indexed") return false;
    if (filters.category && d.category !== filters.category) return false;
    if (
      filters.department &&
      filters.department !== "All Departments" &&
      d.department !== filters.department &&
      d.department !== "All Departments"
    ) {
      return false;
    }
    if (filters.semester && d.semester !== filters.semester) return false;
    return true;
  });

  const matches = [];
  for (const doc of selected) {
    const pages =
      Array.isArray(doc.pages) && doc.pages.length
        ? doc.pages
        : [{ num: 1, text: doc.extractedText || "" }];

    for (const page of pages) {
      for (const chunk of chunkText(page.text)) {
        const plain = chunk.replace(/\s+/g, " ").trim();
        if (!plain) continue;
        const lowerPlain = plain.toLowerCase();
        const chunkTokens = new Set(tokenize(plain));

        let exactHits = 0;
        let partialHits = 0;
        for (const tok of qAll) {
          if (chunkTokens.has(tok)) {
            exactHits++;
          } else if (lowerPlain.includes(tok)) {
            partialHits += 0.6;
          }
        }

        const totalHits = exactHits + partialHits;
        if (totalHits === 0) continue;

        const baseRatio = totalHits / Math.max(qAll.length, 1);
        const queryPhraseBoost = lowerPlain.includes(query.toLowerCase().trim())
          ? 20
          : 0;
        let score = Math.min(
          99,
          Math.max(15, Math.round(baseRatio * 85 + queryPhraseBoost))
        );

        if (feeQuery) {
          const docName = `${doc.name} ${doc.category}`.toLowerCase();
          if (/fee|admission|program/.test(docName)) score += 16;
          if (/overview/.test(docName)) score -= 12;
          if (/₹|tuition fee|examination fee|per annum|per year/i.test(plain))
            score += 20;
          if (askedPrograms.length > 0) {
            const programHits = askedPrograms.filter((p) =>
              PROGRAM_PATTERNS[p].test(plain)
            ).length;
            score += programHits * 10;
          }
          score = Math.max(10, Math.min(99, score));
        }

        if (latestOfficialQuery) {
          const docName = `${doc.name} ${doc.category}`.toLowerCase();
          if (/latest|official updates/.test(docName)) score += 20;
          if (/overview/.test(docName)) score -= 8;
          score = Math.max(10, Math.min(99, score));
        }

        matches.push({
          doc,
          pageNumber: page.num || 1,
          chunk: plain,
          score,
          matchedText: findMatchedPhrase(plain, qAll) || query,
        });
      }
    }
  }

  if (latestOfficialQuery) {
    const latestDoc = selected.find((d) =>
      /official_latest_updates|latest_updates/i.test(d.name)
    );
    if (latestDoc) {
      const latestPages =
        Array.isArray(latestDoc.pages) && latestDoc.pages.length
          ? latestDoc.pages
          : [{ num: 1, text: latestDoc.extractedText || "" }];
      const q = query.toLowerCase();
      let targetPage = latestPages[0];

      if (/admission|apply|application/.test(q)) {
        const found = latestPages.find((p) =>
          /admissions|application fee|register|upload/i.test(p.text)
        );
        if (found) targetPage = found;
      } else if (/placement|package|recruit/.test(q)) {
        const found = latestPages.find((p) =>
          /highest package|average package|batch 2026|batch 2027|selected/i.test(
            p.text
          )
        );
        if (found) targetPage = found;
      }

      const plain = (targetPage.text || "").replace(/\s+/g, " ").trim();
      if (plain) {
        matches.push({
          doc: latestDoc,
          pageNumber: targetPage.num || 1,
          chunk: plain,
          score: 99,
          matchedText: findMatchedPhrase(plain, qAll) || query,
        });
      }
    }
  }

  // Deduplicate closely overlapping chunks from the same doc & page
  matches.sort((a, b) => b.score - a.score);
  const picked = [];
  for (const m of matches) {
    const duplicate = picked.some(
      (p) =>
        p.doc.id === m.doc.id &&
        p.pageNumber === m.pageNumber &&
        p.chunk.slice(0, 120) === m.chunk.slice(0, 120)
    );
    if (!duplicate) picked.push(m);
    if (picked.length >= 3) break;
  }
  return picked;
}

function formatRagAnswer(query, matches) {
  if (!matches.length) {
    return (
      "I could not find a matching passage in the currently indexed university documents for that question.\n\n" +
      "- Try clearing active category, department, or semester filters.\n" +
      "- Rephrase with specific keywords (e.g. *attendance*, *fees*, *hostel*, *exam*).\n" +
      "- If the relevant policy hasn't been uploaded yet, ask an administrator to upload and index it."
    );
  }

  if (isFeeQuery(query)) {
    const askedPrograms = getAskedPrograms(query);
    const docsByPriority = [];
    for (const m of matches) {
      if (!docsByPriority.some((d) => d.id === m.doc.id))
        docsByPriority.push(m.doc);
    }

    const lines = ["### Fee Information", ""];
    if (askedPrograms.length === 0) {
      lines.push(
        "I found fee-related information in the indexed admission documents. Please check the source chips below for exact program-wise values."
      );
    } else {
      for (const program of askedPrograms) {
        const label = program.toUpperCase();
        let feeLines = [];
        let sourceDoc = null;

        for (const doc of docsByPriority) {
          const extracted =
            typeof doc.extractedText === "string" ? doc.extractedText : "";
          if (!extracted) continue;
          const found = extractFeeLinesForProgram(extracted, program);
          if (found.length > 0) {
            feeLines = found;
            sourceDoc = doc.name;
            break;
          }
        }

        if (feeLines.length > 0) {
          lines.push(`- **${label}:**`);
          for (const l of feeLines) lines.push(`  - ${l}`);
          if (sourceDoc) lines.push(`  - Source: ${sourceDoc}`);
        } else {
          lines.push(
            `- **${label}:** I could not find a clear fee line for this program in the currently indexed documents.`
          );
        }
        lines.push("");
      }
    }

    if (matches.length > 0) {
      lines.push("### Supporting Sources");
      for (const m of matches) {
        lines.push(
          `- **${m.doc.name}** (p. ${m.pageNumber}) — relevance ${m.score}%`
        );
      }
    }

    lines.push(
      "",
      "> Click any source chip below to inspect the full highlighted passage in the Source Document panel."
    );

    return lines.join("\n");
  }

  if (isLatestOfficialQuery(query)) {
    const preferred =
      matches.find((m) =>
        /latest_updates|official_latest_updates/i.test(m.doc.name)
      ) || matches[0];
    const text = preferred?.chunk || "";
    const q = query.toLowerCase();
    const lines = ["### Official Latest Update", ""];

    if (/admission|apply|application/.test(q)) {
      const picks = text
        .split(/(?<=[.!?])\s+/)
        .map((s) => s.trim())
        .filter((s) =>
          /admission|application fee|register|upload|required documents|2027/i.test(
            s
          )
        )
        .slice(0, 5);
      if (picks.length) {
        lines.push("Based on official Galgotias sources:", "");
        for (const p of picks) lines.push(`- ${p}`);
      } else {
        lines.push(text.slice(0, 700));
      }
    } else if (/placement|package|recruit/.test(q)) {
      const picks = text
        .split(/(?<=[.!?])\s+/)
        .map((s) => s.trim())
        .filter((s) =>
          /highest package|average package|selected|batch 2026|batch 2027|lpa/i.test(
            s
          )
        )
        .slice(0, 6);
      if (picks.length) {
        lines.push("Based on official Galgotias sources:", "");
        for (const p of picks) lines.push(`- ${p}`);
      } else {
        lines.push(text.slice(0, 700));
      }
    } else {
      lines.push(text.slice(0, 700));
    }

    lines.push("", "### Supporting Sources");
    for (const m of matches) {
      lines.push(
        `- **${m.doc.name}** (p. ${m.pageNumber}) — relevance ${m.score}%`
      );
    }

    lines.push(
      "",
      "> Only official Galgotias University indexed sources are used for this answer."
    );
    return lines.join("\n");
  }

  const top = matches[0];
  const qTokens = tokenize(query);
  // Split on sentence boundaries OR newlines so structured bullet/fee lines are preserved
  const segments = top.chunk
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const scoredSegments = segments.map((s, idx) => {
    const lower = s.toLowerCase();
    const hits = qTokens.filter((t) => lower.includes(t)).length;
    return { s, hits, idx };
  });

  // Include matching segments plus their immediate following lines (e.g. fee/bullet details under a heading)
  const pickedIndices = new Set();
  for (const item of scoredSegments) {
    if (item.hits > 0) {
      pickedIndices.add(item.idx);
      if (item.idx + 1 < segments.length) pickedIndices.add(item.idx + 1);
      if (item.idx + 2 < segments.length) pickedIndices.add(item.idx + 2);
    }
  }
  const keyPoints = [...pickedIndices]
    .sort((a, b) => a - b)
    .slice(0, 8)
    .map((idx) => segments[idx]);

  const lines = [
    `### Answer from **${top.doc.name}** (Page ${top.pageNumber})`,
    "",
  ];

  if (keyPoints.length > 0) {
    lines.push(keyPoints.join(" "));
  } else {
    lines.push(top.chunk.slice(0, 600));
  }

  if (matches.length > 1) {
    lines.push("", "### Additional Supporting Context");
    for (const m of matches.slice(1)) {
      lines.push(`- **${m.doc.name}** (p. ${m.pageNumber}): ${m.matchedText}`);
    }
  }

  lines.push(
    "",
    "> Click any source chip below to inspect the full highlighted passage in the Source Document panel."
  );

  return lines.join("\n");
}

app.post("/api/v1/chats/:chatId/query", async (req, res) => {
  const c = db.chats.find(
    (x) => x.id === req.params.chatId && x.userId === req.user.id
  );
  if (!c) return error(res, 404, "Chat not found", "NOT_FOUND");

  const schema = z.object({
    query: z.string().trim().min(2).max(2000),
    filters: z
      .object({
        category: z.string().optional(),
        department: z.string().optional(),
        semester: z.coerce.number().optional(),
      })
      .optional(),
    regenerate: z.boolean().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return error(res, 400, parsed.error.issues[0].message, "VALIDATION_ERROR");
  }

  const start = Date.now();
  const matches = searchDocuments(parsed.data.query, parsed.data.filters || {});
  const timestamp = now();

  let userMessage;
  if (parsed.data.regenerate) {
    const chatMsgs = db.messages
      .filter((m) => m.chatId === c.id)
      .sort((a, b) => a.timestamp.localeCompare(b.timestamp));
    const lastMsg = chatMsgs.at(-1);
    if (lastMsg?.role === "assistant") {
      db.messages = db.messages.filter((m) => m.id !== lastMsg.id);
    }
    const lastUser = [...chatMsgs].reverse().find((m) => m.role === "user");
    if (lastUser && lastUser.content === parsed.data.query) {
      userMessage = lastUser;
    }
  }

  if (!userMessage) {
    userMessage = {
      id: id("msg"),
      chatId: c.id,
      role: "user",
      content: parsed.data.query,
      timestamp,
    };
    db.messages.push(userMessage);
  }

  let confidence = "low";
  let citations = [];
  if (matches.length) {
    const top = matches[0];
    citations = matches.map((m) => ({
      id: id("cit"),
      documentId: m.doc.id,
      documentName: m.doc.name,
      pageNumber: m.pageNumber,
      relevanceScore: m.score,
      snippet: m.chunk.slice(0, 750),
      matchedText: m.matchedText,
    }));
    confidence = top.score >= 65 ? "high" : top.score >= 35 ? "medium" : "low";
  }

  const content = formatRagAnswer(parsed.data.query, matches);
  const assistantMessage = {
    id: id("msg"),
    chatId: c.id,
    role: "assistant",
    content,
    citations,
    confidence,
    timestamp: now(),
  };

  db.messages.push(assistantMessage);
  if (c.title === "New Chat") c.title = parsed.data.query.slice(0, 60);
  c.updatedAt = assistantMessage.timestamp;
  db.queries.push({
    id: id("query"),
    chatId: c.id,
    userId: req.user.id,
    question: parsed.data.query,
    category:
      parsed.data.filters?.category || matches[0]?.doc.category || "General",
    confidence,
    responseTime: Date.now() - start,
    createdAt: timestamp,
  });
  await saveDb(db);
  res.json({ userMessage, assistantMessage });
});

// ─── Feedback ─────────────────────────────────────────────────────────────────

app.post("/api/v1/feedback", async (req, res) => {
  const schema = z.object({
    messageId: z.string().min(1),
    value: z.enum(["up", "down"]),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return error(res, 400, parsed.error.issues[0].message, "VALIDATION_ERROR");
  }
  const message = db.messages.find((m) => m.id === parsed.data.messageId);
  if (!message) return error(res, 404, "Message not found", "NOT_FOUND");
  const chat = db.chats.find((c) => c.id === message.chatId);
  if (!chat || chat.userId !== req.user.id) {
    return error(res, 403, "Access denied", "FORBIDDEN");
  }
  message.feedback = parsed.data.value;
  const existing = db.feedback.findIndex(
    (f) => f.messageId === parsed.data.messageId
  );
  const entry = {
    messageId: parsed.data.messageId,
    value: parsed.data.value,
    userId: req.user.id,
    updatedAt: now(),
  };
  if (existing >= 0) db.feedback[existing] = entry;
  else db.feedback.push(entry);

  await saveDb(db);
  res.json({ success: true });
});

// ─── Document Viewing (available to all authenticated users for indexed docs) ─

app.get("/api/v1/documents/:id/content", async (req, res) => {
  const doc = db.documents.find((d) => d.id === req.params.id);
  if (!doc) return error(res, 404, "Document not found", "NOT_FOUND");
  if (req.user.role !== "admin" && doc.status !== "indexed") {
    return error(res, 403, "Document is not accessible", "FORBIDDEN");
  }
  res.json({
    ...publicDoc(doc),
    extractedText: doc.extractedText || "",
    pages:
      Array.isArray(doc.pages) && doc.pages.length
        ? doc.pages
        : [{ num: 1, text: doc.extractedText || "" }],
  });
});

app.get("/api/v1/documents/:id/download", async (req, res) => {
  const doc = db.documents.find((d) => d.id === req.params.id);
  if (!doc) return error(res, 404, "Document not found", "NOT_FOUND");
  if (req.user.role !== "admin" && doc.status !== "indexed") {
    return error(res, 403, "Document is not accessible", "FORBIDDEN");
  }
  if (!doc.filePath)
    return error(res, 404, "File not found on disk", "NOT_FOUND");
  try {
    await fs.access(doc.filePath);
    res.download(path.resolve(doc.filePath), doc.name, { dotfiles: "allow" });
  } catch {
    return error(res, 404, "File missing from storage", "NOT_FOUND");
  }
});

// ─── Admin Document Management ────────────────────────────────────────────────

app.use("/api/v1/documents", admin);

app.get("/api/v1/documents", async (req, res) => {
  let docs = [...db.documents];
  const search = String(req.query.search || "")
    .trim()
    .toLowerCase();
  if (search) {
    docs = docs.filter(
      (d) =>
        d.name.toLowerCase().includes(search) ||
        d.category.toLowerCase().includes(search) ||
        d.department.toLowerCase().includes(search)
    );
  }
  if (req.query.category && req.query.category !== "undefined") {
    docs = docs.filter((d) => d.category === req.query.category);
  }
  if (
    req.query.department &&
    req.query.department !== "undefined" &&
    req.query.department !== "All Departments"
  ) {
    docs = docs.filter((d) => d.department === req.query.department);
  }
  if (req.query.status && req.query.status !== "undefined") {
    docs = docs.filter((d) => d.status === req.query.status);
  }

  const page = Math.max(1, Number(req.query.page || 1));
  const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize || 10)));
  const sortBy = String(req.query.sortBy || "uploadDate");
  const dir = req.query.sortDir === "asc" ? 1 : -1;

  docs.sort((a, b) => {
    const va = a[sortBy];
    const vb = b[sortBy];
    if (typeof va === "number" && typeof vb === "number") {
      return (va - vb) * dir;
    }
    return String(va || "").localeCompare(String(vb || "")) * dir;
  });

  const total = docs.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginated = docs.slice((safePage - 1) * pageSize, safePage * pageSize);

  res.json({
    data: paginated.map(publicDoc),
    total,
    page: safePage,
    pageSize,
    totalPages: total === 0 ? 0 : totalPages,
  });
});

const storage = multer.diskStorage({
  destination: UPLOAD_DIR,
  filename: (_req, file, cb) =>
    cb(
      null,
      `${Date.now()}-${crypto.randomBytes(4).toString("hex")}${path.extname(
        file.originalname
      )}`
    ),
});

const upload = multer({
  storage,
  limits: { fileSize: 50 * 1024 * 1024 },
  fileFilter: (_req, file, cb) =>
    [".pdf", ".docx", ".txt"].includes(
      path.extname(file.originalname).toLowerCase()
    )
      ? cb(null, true)
      : cb(new Error("Only PDF, DOCX, and TXT files are allowed")),
});

app.post(
  "/api/v1/documents/upload",
  upload.single("file"),
  async (req, res) => {
    if (!req.file) {
      return error(res, 400, "File is required", "VALIDATION_ERROR");
    }
    const schema = z.object({
      category: z.string().trim().min(1),
      department: z.string().trim().min(1),
      semester: z.coerce.number().int().min(1).max(12).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      await fs.unlink(req.file.path).catch(() => {});
      return error(
        res,
        400,
        parsed.error.issues[0].message,
        "VALIDATION_ERROR"
      );
    }

    const doc = {
      id: id("doc"),
      name: req.file.originalname,
      category: parsed.data.category,
      department: parsed.data.department,
      semester: parsed.data.semester,
      uploadDate: now(),
      size: req.file.size,
      status: "processing",
      pageCount: undefined,
      uploadedBy: req.user.id,
      filePath: req.file.path,
      extractedText: "",
      pages: [],
    };
    db.documents.push(doc);
    await saveDb(db);

    try {
      const extracted = await extractDocumentContent(
        req.file.path,
        req.file.originalname
      );
      doc.extractedText = extracted.extractedText;
      doc.pages = extracted.pages;
      doc.pageCount = extracted.pageCount;
      doc.status = "indexed";
    } catch (err) {
      console.error("Extraction error:", err);
      doc.status = "failed";
    }
    await saveDb(db);
    res.status(201).json(publicDoc(doc));
  }
);

app.post("/api/v1/documents/:id/reindex", async (req, res) => {
  const doc = db.documents.find((d) => d.id === req.params.id);
  if (!doc) return error(res, 404, "Document not found", "NOT_FOUND");
  doc.status = "processing";
  await saveDb(db);
  try {
    const extracted = await extractDocumentContent(doc.filePath, doc.name);
    doc.extractedText = extracted.extractedText;
    doc.pages = extracted.pages;
    doc.pageCount = extracted.pageCount;
    doc.status = "indexed";
  } catch (err) {
    console.error("Reindex error:", err);
    doc.status = "failed";
  }
  await saveDb(db);
  res.json(publicDoc(doc));
});

app.delete("/api/v1/documents/:id", async (req, res) => {
  const doc = db.documents.find((d) => d.id === req.params.id);
  if (!doc) return error(res, 404, "Document not found", "NOT_FOUND");
  if (doc.filePath) await fs.unlink(doc.filePath).catch(() => {});
  db.documents = db.documents.filter((d) => d.id !== doc.id);
  await saveDb(db);
  res.status(204).send();
});

// ─── Analytics (Admin Only) ───────────────────────────────────────────────────

app.get("/api/v1/analytics", admin, async (_req, res) => {
  const indexed = db.documents.filter((d) => d.status === "indexed").length;
  const positive = db.feedback.filter((f) => f.value === "up").length;
  const negative = db.feedback.filter((f) => f.value === "down").length;

  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - i));
    return d.toISOString().slice(0, 10);
  });

  const queriesOverTime = days.map((date) => {
    const q = db.queries.filter((x) => x.createdAt.startsWith(date));
    return {
      date,
      queries: q.length,
      uniqueUsers: new Set(q.map((x) => x.userId)).size,
    };
  });

  const nowMs = Date.now();
  const weekMs = 7 * 24 * 60 * 60 * 1000;
  const currentWeekQueries = db.queries.filter(
    (q) => nowMs - new Date(q.createdAt).getTime() <= weekMs
  );
  const prevWeekQueries = db.queries.filter((q) => {
    const age = nowMs - new Date(q.createdAt).getTime();
    return age > weekMs && age <= 2 * weekMs;
  });

  const calcTrend = (curr, prev) => {
    if (prev === 0) return curr > 0 ? 100 : 0;
    return Math.round(((curr - prev) / prev) * 100);
  };

  const categoryMap = new Map();
  db.queries.forEach((q) =>
    categoryMap.set(q.category, (categoryMap.get(q.category) || 0) + 1)
  );
  const topCategories = [...categoryMap]
    .map(([category, count]) => ({ category, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);

  const questionGroups = new Map();
  for (const q of db.queries) {
    const list = questionGroups.get(q.question) || [];
    list.push(q);
    questionGroups.set(q.question, list);
  }

  const confScore = { high: 3, medium: 2, low: 1 };
  const topQuestions = [...questionGroups]
    .map(([question, items], idx) => {
      const avg =
        items.reduce((sum, x) => sum + (confScore[x.confidence] || 1), 0) /
        items.length;
      const avgConfidence = avg >= 2.5 ? "high" : avg >= 1.5 ? "medium" : "low";
      return {
        id: `top-q-${idx + 1}`,
        question,
        count: items.length,
        category: items.at(-1)?.category || "General",
        avgConfidence,
      };
    })
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);

  const lowMap = new Map();
  for (const q of db.queries.filter((x) => x.confidence === "low")) {
    const existing = lowMap.get(q.question);
    if (existing) {
      existing.asked += 1;
      if (q.createdAt > existing.lastAsked) existing.lastAsked = q.createdAt;
    } else {
      lowMap.set(q.question, {
        id: q.id,
        question: q.question,
        confidence: 25,
        asked: 1,
        lastAsked: q.createdAt,
      });
    }
  }
  const lowConfidenceQuestions = [...lowMap.values()]
    .sort((a, b) => b.lastAsked.localeCompare(a.lastAsked))
    .slice(0, 10);

  const avgMs = db.queries.length
    ? db.queries.reduce((n, q) => n + (q.responseTime || 0), 0) /
      db.queries.length
    : 0;

  res.json({
    kpis: {
      totalQueries: db.queries.length,
      totalQueriesTrend: calcTrend(
        currentWeekQueries.length,
        prevWeekQueries.length
      ),
      activeUsers: new Set(db.queries.map((q) => q.userId)).size,
      activeUsersTrend: calcTrend(
        new Set(currentWeekQueries.map((q) => q.userId)).size,
        new Set(prevWeekQueries.map((q) => q.userId)).size
      ),
      documentsIndexed: indexed,
      documentsIndexedTrend: indexed,
      avgResponseTime: Number((avgMs / 1000).toFixed(2)),
      avgResponseTimeTrend: 0,
      satisfactionRate:
        positive + negative
          ? Math.round((positive / (positive + negative)) * 100)
          : 100,
      satisfactionRateTrend: 0,
    },
    queriesOverTime,
    topCategories,
    feedbackSplit: [
      { name: "Positive", value: positive },
      { name: "Negative", value: negative },
    ],
    topQuestions,
    lowConfidenceQuestions,
  });
});

const DIST_DIR = path.resolve("dist");
const DIST_INDEX = path.join(DIST_DIR, "index.html");
try {
  await fs.access(DIST_INDEX);
  app.use(
    express.static(DIST_DIR, {
      setHeaders: (res, filePath) => {
        if (filePath.endsWith(".html")) {
          res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
        }
      },
    })
  );
  app.use((req, res, next) => {
    if (req.method === "GET" && !req.path.startsWith("/api/")) {
      res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
      return res.sendFile(DIST_INDEX);
    }
    next();
  });
} catch {
  // dist/ not built yet (e.g. local API-only dev mode)
}

app.use((err, _req, res, _next) => {
  if (err instanceof multer.MulterError) {
    return error(res, 400, err.message, "UPLOAD_ERROR");
  }
  if (err?.message === "Only PDF, DOCX, and TXT files are allowed") {
    return error(res, 400, err.message, "INVALID_FILE_TYPE");
  }
  console.error(err);
  return error(
    res,
    500,
    err.message || "Internal server error",
    "INTERNAL_ERROR"
  );
});

app.listen(PORT, "0.0.0.0", () =>
  console.log(`AcadIQ API listening on http://localhost:${PORT}/api/v1`)
);
