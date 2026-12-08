import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import type { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const SESSION_SIGNING_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

type CampusRole = 'student' | 'teacher' | 'staff';

interface PrnAccountRecord {
  prn: string;
  role: CampusRole;
  department: string;
  salt: string;
  passcodeHash: string;
  isDemo: boolean;
}

function hashPasscode(passcode: string, salt: string): string {
  return crypto.scryptSync(passcode, salt, 64).toString('hex');
}

function verifyPasscode(passcode: string, salt: string, expectedHex: string): boolean {
  const actualBuf = crypto.scryptSync(passcode, salt, 64);
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

function createPrnAccount(
  prn: string,
  passcode: string,
  role: CampusRole,
  department: string,
  isDemo: boolean
): PrnAccountRecord {
  const salt = crypto.randomBytes(16).toString('hex');
  return {
    prn: prn.toUpperCase(),
    role,
    department,
    salt,
    passcodeHash: hashPasscode(passcode, salt),
    isDemo,
  };
}

// In-memory NMIET College PRN directory seeded with clearly labeled sample accounts for testing
const prnRegistry = new Map<string, PrnAccountRecord>();
[
  createPrnAccount('72210451K', 'NMIET@2026', 'student', 'Computer Engineering', true),
  createPrnAccount('FAC202601', 'NMIET@2026', 'teacher', 'Information Technology', true),
  createPrnAccount('STF202601', 'NMIET@2026', 'staff', 'Estate & Maintenance', true),
].forEach((acct) => prnRegistry.set(acct.prn, acct));

interface SessionPayload {
  prn: string;
  role: CampusRole;
  department: string;
  exp: number;
}

function signSessionToken(payload: SessionPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SIGNING_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

const FIREBASE_PROJECT_ID = 'campuscare-ai-79679';
const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

let cachedCerts: Record<string, string> = {};
let certsExpiresAt = 0;

async function getFirebasePublicCerts(forceRefresh = false): Promise<Record<string, string>> {
  const now = Date.now();
  if (!forceRefresh && certsExpiresAt > now && Object.keys(cachedCerts).length > 0) {
    return cachedCerts;
  }
  const resp = await fetch(GOOGLE_CERTS_URL);
  if (!resp.ok) {
    throw new Error(`Unable to fetch Firebase public keys (${resp.status}).`);
  }
  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;
  cachedCerts = (await resp.json()) as Record<string, string>;
  certsExpiresAt = now + maxAgeSec * 1000;
  return cachedCerts;
}

interface VerifiedUserContext {
  uid?: string;
  email?: string;
  prn?: string;
  role?: CampusRole;
}

async function verifyFirebaseIdToken(token: string): Promise<VerifiedUserContext | null> {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, sigB64] = parts;
  try {
    const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8')) as {
      alg?: string;
      kid?: string;
    };
    if (header.alg !== 'RS256' || !header.kid) return null;

    let certs = await getFirebasePublicCerts(false);
    let cert = certs[header.kid];
    if (!cert) {
      certs = await getFirebasePublicCerts(true);
      cert = certs[header.kid];
    }
    if (!cert) return null;

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${headerB64}.${payloadB64}`);
    verifier.end();
    const signatureValid = verifier.verify(cert, Buffer.from(sigB64, 'base64url'));
    if (!signatureValid) return null;

    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      aud?: string;
      iss?: string;
      sub?: string;
      exp?: number;
      iat?: number;
      email?: string;
    };

    const nowSec = Math.floor(Date.now() / 1000);
    if (
      payload.aud !== FIREBASE_PROJECT_ID ||
      payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}` ||
      typeof payload.sub !== 'string' ||
      payload.sub.length === 0 ||
      typeof payload.exp !== 'number' ||
      payload.exp <= nowSec ||
      typeof payload.iat !== 'number' ||
      payload.iat > nowSec + 300
    ) {
      return null;
    }

    return {
      uid: payload.sub,
      email: payload.email,
    };
  } catch {
    return null;
  }
}

function verifyLegacyPrnToken(token: string): VerifiedUserContext | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, providedSig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SIGNING_SECRET).update(encoded).digest('base64url');
  const a = Buffer.from(providedSig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed?.prn || typeof parsed.exp !== 'number' || Date.now() > parsed.exp) {
      return null;
    }
    return {
      prn: parsed.prn,
      role: parsed.role,
    };
  } catch {
    return null;
  }
}

async function verifySessionToken(authHeader: string | undefined): Promise<VerifiedUserContext | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  if (!token) return null;
  const firebaseUser = await verifyFirebaseIdToken(token);
  if (firebaseUser) return firebaseUser;
  return verifyLegacyPrnToken(token);
}

function isValidPrnFormat(prn: string): boolean {
  return /^[A-Z0-9\-]{6,18}$/.test(prn.trim().toUpperCase());
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured in server environment secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const VALID_CATEGORIES = [
  'Infrastructure',
  'Water and Hygiene',
  'Academic Issues',
  'Teacher and Faculty Feedback',
  'Student Welfare',
  'Staff Concerns',
  'Other Categories',
] as const;

const NMIET_DEPARTMENTS = [
  'Estate & Electrical Maintenance',
  'IT & Network Infrastructure Cell',
  'Water & Sanitation Services',
  'Academic Dean & Timetable Cell',
  'Computer Engineering Dept',
  'IT Engineering Dept',
  'Mechanical Engineering Dept',
  'E&TC Engineering Dept',
  'Canteen & Mess Committee',
  'Transport & Bus Cell',
  'Campus Security & Safety Office',
  'Student Welfare & Counseling Cell',
  'Internal Complaints Committee (ICC)',
  'Administration & Registrar Office',
] as const;

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok', service: 'campuscare-ai' });
  });

  app.post('/api/auth/prn-login', (req: Request, res: Response) => {
    const rawPrn = String(req.body?.prn ?? '').trim().toUpperCase();
    const passcode = String(req.body?.passcode ?? '');

    if (!isValidPrnFormat(rawPrn)) {
      res.status(400).json({ error: 'Enter a valid NMIET College PRN / Staff ID (6-18 alphanumeric characters).' });
      return;
    }
    if (passcode.length < 4 || passcode.length > 64) {
      res.status(400).json({ error: 'Passcode must be at least 4 characters.' });
      return;
    }

    const account = prnRegistry.get(rawPrn);
    if (!account || !verifyPasscode(passcode, account.salt, account.passcodeHash)) {
      res.status(401).json({
        error: 'Invalid PRN or passcode. Activate your college PRN first or use a sample NMIET PRN to test.',
      });
      return;
    }

    const exp = Date.now() + 12 * 60 * 60 * 1000;
    const token = signSessionToken({
      prn: account.prn,
      role: account.role,
      department: account.department,
      exp,
    });

    res.json({
      token,
      user: {
        prn: account.prn,
        role: account.role,
        department: account.department,
        isDemo: account.isDemo,
      },
    });
  });

  app.post('/api/auth/prn-register', (req: Request, res: Response) => {
    const rawPrn = String(req.body?.prn ?? '').trim().toUpperCase();
    const passcode = String(req.body?.passcode ?? '');
    const role = String(req.body?.role ?? 'student') as CampusRole;
    const department = String(req.body?.department ?? 'NMIET Campus Member').trim().slice(0, 80);

    if (!isValidPrnFormat(rawPrn)) {
      res.status(400).json({ error: 'College PRN / Staff ID must be 6-18 letters or digits.' });
      return;
    }
    if (passcode.length < 6 || passcode.length > 64) {
      res.status(400).json({ error: 'Choose a passcode of at least 6 characters.' });
      return;
    }
    if (!['student', 'teacher', 'staff'].includes(role)) {
      res.status(400).json({ error: 'Invalid campus role selected.' });
      return;
    }
    if (prnRegistry.has(rawPrn)) {
      res.status(409).json({ error: 'This College PRN is already activated. Please sign in with your passcode.' });
      return;
    }

    const created = createPrnAccount(rawPrn, passcode, role, department || 'NMIET Campus Member', false);
    prnRegistry.set(created.prn, created);

    const exp = Date.now() + 12 * 60 * 60 * 1000;
    const token = signSessionToken({
      prn: created.prn,
      role: created.role,
      department: created.department,
      exp,
    });

    res.status(201).json({
      token,
      user: {
        prn: created.prn,
        role: created.role,
        department: created.department,
        isDemo: false,
      },
    });
  });

  app.get('/api/auth/prn-session', async (req: Request, res: Response) => {
    const session = await verifySessionToken(req.headers.authorization);
    if (!session) {
      res.status(401).json({ error: 'Valid College PRN session required.' });
      return;
    }
    res.json({
      user: {
        uid: session.uid,
        email: session.email,
        prn: session.prn,
        role: session.role,
      },
    });
  });

  app.post('/api/ai/analyze-report', async (req: Request, res: Response) => {
    const session = await verifySessionToken(req.headers.authorization);
    if (!session) {
      res.status(401).json({ error: 'Please sign in before analyzing reports with CampusCare AI.' });
      return;
    }
    try {
      const {
        title,
        description,
        selectedCategory,
        subCategory,
        reportType,
        locationBuilding,
        classroomNumber,
        recentReportsSummary,
      } = req.body ?? {};

      if (typeof title !== 'string' || title.trim().length < 3 || title.length > 200) {
        res.status(400).json({ error: 'Report title must be between 3 and 200 characters.' });
        return;
      }
      if (typeof description !== 'string' || description.trim().length < 10 || description.length > 3500) {
        res.status(400).json({ error: 'Report description must be between 10 and 3500 characters.' });
        return;
      }

      const safeRecent = Array.isArray(recentReportsSummary)
        ? recentReportsSummary.slice(0, 20).map((item) => ({
            trackingId: String(item?.trackingId ?? '').slice(0, 32),
            title: String(item?.title ?? '').slice(0, 120),
            category: String(item?.category ?? '').slice(0, 60),
            locationBuilding: String(item?.locationBuilding ?? '').slice(0, 80),
            classroomNumber: String(item?.classroomNumber ?? '').slice(0, 40),
            status: String(item?.status ?? '').slice(0, 30),
          }))
        : [];

      const ai = getGeminiClient();

      const prompt = [
        `Analyze this campus report submitted at Nutan College of Engineering (NMIET), Talegaon:`,
        `Title: ${title.trim()}`,
        `Description: ${description.trim()}`,
        `User Selected Category: ${String(selectedCategory || 'Not specified').slice(0, 80)}`,
        `Sub-category: ${String(subCategory || 'Not specified').slice(0, 80)}`,
        `Report Type: ${String(reportType || 'complaint').slice(0, 40)}`,
        `Location Building: ${String(locationBuilding || 'Not specified').slice(0, 80)}`,
        `Room/Area: ${String(classroomNumber || 'Not specified').slice(0, 40)}`,
        ``,
        `Recent non-sensitive campus reports for duplicate check:`,
        JSON.stringify(safeRecent),
        ``,
        `Allowed categories: ${VALID_CATEGORIES.join(', ')}`,
        `Allowed departments: ${NMIET_DEPARTMENTS.join(', ')}`,
      ].join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            'You are an impartial campus triage assistant for Nutan College of Engineering (NMIET), Talegaon. ' +
            'Categorize reports accurately, summarize long text neutrally in 1-2 sentences, suggest a priority level with clear operational reasoning, ' +
            'identify potential duplicate open reports in the same location/category, detect abusive/profane/threatening language for human moderation, ' +
            'and suggest the responsible college department. ' +
            'CRITICAL ETHICAL RULE: Never judge or decide whether allegations against teachers, staff, or students are true or false. ' +
            'Whenever a report involves harassment, bullying, discrimination, or personal allegations against an individual, set requiresHumanSensitiveReview to true and assign to an impartial review committee.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              suggestedCategory: { type: Type.STRING },
              suggestedSubCategory: { type: Type.STRING },
              summary: { type: Type.STRING },
              priority: { type: Type.STRING },
              priorityReason: { type: Type.STRING },
              suggestedDepartment: { type: Type.STRING },
              duplicateMatchIds: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              duplicateExplanation: { type: Type.STRING },
              moderationFlag: { type: Type.BOOLEAN },
              moderationReason: { type: Type.STRING },
              requiresHumanSensitiveReview: { type: Type.BOOLEAN },
            },
            required: [
              'suggestedCategory',
              'suggestedSubCategory',
              'summary',
              'priority',
              'priorityReason',
              'suggestedDepartment',
              'duplicateMatchIds',
              'duplicateExplanation',
              'moderationFlag',
              'moderationReason',
              'requiresHumanSensitiveReview',
            ],
          },
        },
      });

      const rawText = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawText);

      const categoryValid = VALID_CATEGORIES.includes(parsed.suggestedCategory)
        ? parsed.suggestedCategory
        : VALID_CATEGORIES.includes(selectedCategory)
          ? selectedCategory
          : 'Other Categories';

      const validPriorities = ['Low', 'Medium', 'High', 'Critical'];
      const priorityValid = validPriorities.includes(parsed.priority) ? parsed.priority : 'Medium';

      res.json({
        suggestedCategory: categoryValid,
        suggestedSubCategory: String(parsed.suggestedSubCategory || subCategory || '').slice(0, 80),
        summary: String(parsed.summary || '').slice(0, 400),
        priority: priorityValid,
        priorityReason: String(parsed.priorityReason || '').slice(0, 400),
        suggestedDepartment: String(parsed.suggestedDepartment || 'Administration & Registrar Office').slice(0, 80),
        duplicateMatchIds: Array.isArray(parsed.duplicateMatchIds)
          ? parsed.duplicateMatchIds.slice(0, 5).map((id: unknown) => String(id).slice(0, 32))
          : [],
        duplicateExplanation: String(parsed.duplicateExplanation || 'No matching open reports found.').slice(0, 300),
        moderationFlag: Boolean(parsed.moderationFlag),
        moderationReason: String(parsed.moderationReason || '').slice(0, 250),
        requiresHumanSensitiveReview: Boolean(parsed.requiresHumanSensitiveReview),
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to analyze report with Gemini AI.';
      console.error('AI analyze-report error:', message);
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/ai/weekly-summary', async (req: Request, res: Response) => {
    const session = await verifySessionToken(req.headers.authorization);
    if (!session) {
      res.status(401).json({ error: 'Please sign in before generating AI campus summaries.' });
      return;
    }
    try {
      const { reports } = req.body ?? {};
      if (!Array.isArray(reports) || reports.length === 0) {
        res.status(400).json({ error: 'At least one report is required to generate a weekly summary.' });
        return;
      }

      const compactReports = reports.slice(0, 60).map((r) => ({
        trackingId: String(r?.trackingId ?? '').slice(0, 32),
        title: r?.isSensitive ? '[Confidential Sensitive Report]' : String(r?.title ?? '').slice(0, 120),
        category: String(r?.category ?? '').slice(0, 60),
        subCategory: String(r?.subCategory ?? '').slice(0, 60),
        locationBuilding: r?.isSensitive ? 'Restricted' : String(r?.locationBuilding ?? '').slice(0, 60),
        department: String(r?.assignedDepartment || r?.department || 'General').slice(0, 60),
        status: String(r?.status ?? '').slice(0, 30),
        priority: String(r?.priority ?? '').slice(0, 20),
      }));

      const ai = getGeminiClient();

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Generate a structured weekly campus operations & problem summary for Nutan College of Engineering (NMIET), Talegaon based on these anonymized records:\n${JSON.stringify(compactReports)}`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            'You are an executive campus operations analyst for NMIET Talegaon. Summarize trends, identify recurring physical/academic/IT clusters, and provide practical action items. Never include personal identifiers or speculate on confidential allegations.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              periodLabel: { type: Type.STRING },
              executiveSummary: { type: Type.STRING },
              recurringClusters: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              recommendedActions: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: ['periodLabel', 'executiveSummary', 'recurringClusters', 'recommendedActions'],
          },
        },
      });

      const rawText = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawText);

      res.json({
        periodLabel: String(parsed.periodLabel || 'Weekly Campus Briefing').slice(0, 60),
        executiveSummary: String(parsed.executiveSummary || '').slice(0, 2500),
        recurringClusters: Array.isArray(parsed.recurringClusters)
          ? parsed.recurringClusters.slice(0, 8).map((c: unknown) => String(c).slice(0, 220))
          : [],
        recommendedActions: Array.isArray(parsed.recommendedActions)
          ? parsed.recommendedActions.slice(0, 8).map((a: unknown) => String(a).slice(0, 220))
          : [],
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to generate weekly campus summary.';
      console.error('AI weekly-summary error:', message);
      res.status(500).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CampusCare AI server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
