import 'dotenv/config';
import crypto from 'crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { askServiceAssistant } from './server/ai';
import { buildTimeline, hashPassword, verifyPassword } from './server/data';
import {
  executeInteroperabilityFetch,
  getDepartmentDisplayName,
} from './server/interoperability';
import { addNotification, loadDatabase, saveDatabase, sanitizeUser } from './server/store';
import type {
  Application,
  ApplicationStatus,
  CitizenDocument,
  ConsentRequest,
  DepartmentId,
  StandardizedRecord,
  User,
} from './src/types';

const PORT = Number(process.env.PORT || 3000);
const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

interface AuthenticatedRequest extends Request {
  user?: User;
}

function signToken(userId: string): string {
  const payload = Buffer.from(
    JSON.stringify({
      uid: userId,
      iat: Date.now(),
      exp: Date.now() + 1000 * 60 * 60 * 12,
    })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyToken(token: string): string | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8')) as {
      uid: string;
      exp: number;
    };
    if (!decoded.uid || Date.now() > decoded.exp) return null;
    return decoded.uid;
  } catch {
    return null;
  }
}

const SESSION_COOKIE_NAME = 'govconnect_session';

function parseCookieValue(cookieHeader: string | undefined, name: string): string | null {
  if (!cookieHeader) return null;
  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const idx = pair.indexOf('=');
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    if (key === name) {
      return decodeURIComponent(pair.slice(idx + 1).trim());
    }
  }
  return null;
}

function setSessionCookie(req: Request, res: Response, token: string): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${60 * 60 * 12}`,
  ];
  if (isHttps) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(req: Request, res: Response): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'Max-Age=0',
  ];
  if (isHttps) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  const bearerToken =
    authHeader && authHeader.startsWith('Bearer ')
      ? authHeader.slice('Bearer '.length).trim()
      : null;
  const cookieToken = parseCookieValue(req.headers.cookie, SESSION_COOKIE_NAME);
  const token = bearerToken || cookieToken;

  if (!token) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }

  // CSRF check for cookie-authenticated state-changing requests
  if (!bearerToken && cookieToken && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    const hasCustomHeader = req.headers['x-requested-with'] === 'GovConnect-SPA';
    const originHeader = req.headers.origin;
    const expectedHost = (req.headers['x-forwarded-host'] || req.headers.host || '').toString();
    let originMatches = false;
    if (originHeader && expectedHost) {
      try {
        originMatches = new URL(originHeader).host === expectedHost;
      } catch {
        originMatches = false;
      }
    }
    if (!hasCustomHeader && !originMatches) {
      res.status(403).json({ error: 'Invalid request origin.' });
      return;
    }
  }

  const userId = verifyToken(token);
  if (!userId) {
    res.status(401).json({ error: 'Invalid or expired session token.' });
    return;
  }
  const db = loadDatabase();
  const found = db.users.find((u) => u.id === userId);
  if (!found) {
    res.status(401).json({ error: 'User account no longer exists.' });
    return;
  }
  req.user = sanitizeUser(found);
  next();
}

function requireRole(role: 'citizen' | 'officer') {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (req.user.role !== role) {
      res.status(403).json({
        error: `Access denied. ${role === 'officer' ? 'Department Officer' : 'Citizen'} role required.`,
      });
      return;
    }
    next();
  };
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));

  // Ensure DB initialized on startup
  loadDatabase();

  // =========================================================================
  // 1. MOCK GOVERNMENT DEPARTMENT ENDPOINTS (Heterogeneous Legacy Formats)
  // =========================================================================
  app.get('/api/mock-depts/revenue/citizen/:aadhaarLast4', (req, res) => {
    if (req.query.simulateError === 'true') {
      res.status(503).json({
        error: 'Revenue Department e-District node temporarily unavailable (Simulated 503 Timeout).',
        department: 'revenue',
      });
      return;
    }
    const db = loadDatabase();
    const key = String(req.params.aadhaarLast4).replace(/[^0-9]/g, '').slice(0, 4);
    const record = db.mockDepartmentRecords.revenue[key];
    if (!record) {
      res.status(404).json({
        error: `No Revenue Department record found for Aadhaar ending ${key}.`,
      });
      return;
    }
    res.json(record);
  });

  app.get('/api/mock-depts/education/student/:aadhaarLast4', (req, res) => {
    if (req.query.simulateError === 'true') {
      res.status(503).json({
        error: 'Education Department Academic Registry did not respond (Simulated 503 Error).',
        department: 'education',
      });
      return;
    }
    const db = loadDatabase();
    const key = String(req.params.aadhaarLast4).replace(/[^0-9]/g, '').slice(0, 4);
    const record = db.mockDepartmentRecords.education[key];
    if (!record) {
      res.status(404).json({
        error: `No Education Department student profile found for Aadhaar ending ${key}.`,
      });
      return;
    }
    res.json(record);
  });

  app.get('/api/mock-depts/social-welfare/beneficiary/:aadhaarLast4', (req, res) => {
    if (req.query.simulateError === 'true') {
      res.status(503).json({
        error: 'Social Welfare DBT Gateway returned an upstream error (Simulated 503 Error).',
        department: 'social_welfare',
      });
      return;
    }
    const db = loadDatabase();
    const key = String(req.params.aadhaarLast4).replace(/[^0-9]/g, '').slice(0, 4);
    const record = db.mockDepartmentRecords.social_welfare[key];
    if (!record) {
      res.status(404).json({
        error: `No Social Welfare beneficiary record found for Aadhaar ending ${key}.`,
      });
      return;
    }
    res.json(record);
  });

  // =========================================================================
  // 2. AUTHENTICATION & CITIZEN REGISTRATION
  // =========================================================================
  app.get('/api/auth/demo-accounts', (_req, res) => {
    const db = loadDatabase();
    const seededIds = new Set([
      'cit-aarav',
      'cit-priya',
      'off-revenue',
      'off-education',
      'off-welfare',
    ]);
    const demoUsers = db.users
      .filter((u) => seededIds.has(u.id))
      .map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        role: u.role,
        departmentId: u.departmentId,
        departmentName: u.departmentId ? getDepartmentDisplayName(u.departmentId) : undefined,
        designation: u.designation,
        defaultPasswordHint: u.role === 'citizen' ? 'Citizen@123' : 'Officer@123',
      }));
    res.json({ accounts: demoUsers });
  });

  app.post('/api/auth/register', (req, res) => {
    const fullName = typeof req.body?.fullName === 'string' ? req.body.fullName.trim() : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const mobile = typeof req.body?.mobile === 'string' ? req.body.mobile.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const confirmPassword =
      typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';

    if (!fullName || !email || !mobile || !password || !confirmPassword) {
      res.status(400).json({ error: 'All registration fields are required.' });
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }

    const digitsOnly = mobile.replace(/\D/g, '');
    if (digitsOnly.length < 10) {
      res.status(400).json({ error: 'Please enter a valid 10-digit mobile number.' });
      return;
    }

    if (password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters long.' });
      return;
    }

    if (password !== confirmPassword) {
      res.status(400).json({ error: 'Password and Confirm Password do not match.' });
      return;
    }

    const db = loadDatabase();
    const duplicate = db.users.find((u) => u.email.toLowerCase() === email);
    if (duplicate) {
      res.status(409).json({ error: 'An account with this email address already exists.' });
      return;
    }

    // Generate unique 4-digit demo reference for mock interop lookup
    let aadhaarLast4 = String(Math.floor(1000 + Math.random() * 8999));
    while (db.mockDepartmentRecords.revenue[aadhaarLast4]) {
      aadhaarLast4 = String(Math.floor(1000 + Math.random() * 8999));
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const newUserId = `cit-reg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    db.users.push({
      id: newUserId,
      name: fullName,
      email,
      passwordHash: hashPassword(password, salt),
      role: 'citizen',
      mobile,
      address: 'Resident Address, Bengaluru, Karnataka',
      district: 'Bengaluru Urban',
      state: 'Karnataka',
      aadhaarLast4,
      isDemo: true,
    });

    // Seed mock department records for the new citizen so interoperability works out of the box
    db.mockDepartmentRecords.revenue[aadhaarLast4] = {
      citizen_ref: `REV-KA-${aadhaarLast4}`,
      rev_full_name: fullName.toUpperCase(),
      annual_income_inr: 210000,
      residence_district: 'Bengaluru Urban',
      residence_state: 'Karnataka',
      domicile_years: 8,
      caste_category: 'General',
      revenue_circle: 'Bengaluru South Taluk',
      verified_at: new Date().toISOString(),
    };
    db.mockDepartmentRecords.education[aadhaarLast4] = {
      studentProfile: {
        name: fullName,
        enrollmentId: `EDU-2026-${aadhaarLast4}`,
        institution: 'State Institute of Technology',
        course: 'Undergraduate Program',
        academicYear: '2026-27',
        percentage: '81.5%',
        scholarshipEligible: true,
      },
      verificationStatus: 'INSTITUTION_VERIFIED',
      lastSynced: new Date().toISOString(),
    };
    db.mockDepartmentRecords.social_welfare[aadhaarLast4] = {
      beneficiaryCode: `SWD-KA-2026-${aadhaarLast4}`,
      applicantName: fullName,
      familyCategory: 'Standard Resident Household',
      rationCardType: 'Priority Household (PHH)',
      bplStatus: 'Non-BPL / Subsidized',
      activeSchemesCount: 0,
      bankLinked: 'YES (DBT Active)',
      welfareZone: 'Bengaluru South Zone 2',
    };

    saveDatabase(db);
    res.status(201).json({
      message: 'Registration successful. Please sign in with your new account.',
    });
  });

  app.post('/api/auth/login', (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const requestedRole =
      req.body?.role === 'citizen' || req.body?.role === 'officer'
        ? req.body.role
        : undefined;

    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const db = loadDatabase();
    const found = db.users.find((u) => u.email.toLowerCase() === email);
    if (!found || !verifyPassword(password, found.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    if (requestedRole && found.role !== requestedRole) {
      res.status(403).json({
        error:
          found.role === 'officer'
            ? 'This is a Department Officer account. Please use the Department Officer Login tab.'
            : 'This is a Citizen account. Please use the Citizen Login tab.',
      });
      return;
    }

    const token = signToken(found.id);
    setSessionCookie(req, res, token);
    res.json({
      token,
      user: sanitizeUser(found),
    });
  });

  app.post('/api/auth/logout', (req, res) => {
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({ user: req.user });
  });

  // =========================================================================
  // 3. DEPARTMENTS & GOVERNMENT SERVICES
  // =========================================================================
  app.get('/api/departments', requireAuth, (_req, res) => {
    const db = loadDatabase();
    res.json({ departments: db.departments });
  });

  app.get('/api/services', requireAuth, (req, res) => {
    const db = loadDatabase();
    const department = typeof req.query.department === 'string' ? req.query.department : 'all';
    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';

    let filtered = db.services;
    if (department !== 'all') {
      filtered = filtered.filter((s) => s.departmentId === department);
    }
    if (search) {
      filtered = filtered.filter(
        (s) =>
          s.name.toLowerCase().includes(search) ||
          s.departmentName.toLowerCase().includes(search) ||
          s.shortDescription.toLowerCase().includes(search)
      );
    }
    res.json({ services: filtered });
  });

  // =========================================================================
  // 4. APPLICATIONS (Citizen & Officer Scoped)
  // =========================================================================
  app.get('/api/applications', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = loadDatabase();
    const user = req.user!;
    if (user.role === 'citizen') {
      const own = db.applications.filter((a) => a.citizenId === user.id);
      res.json({ applications: own });
      return;
    }

    // Officer only sees applications for their assigned department
    const deptApps = db.applications.filter((a) => a.departmentId === user.departmentId);
    res.json({ applications: deptApps });
  });

  app.post('/api/applications', requireAuth, requireRole('citizen'), (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const db = loadDatabase();

    const serviceId = typeof req.body?.serviceId === 'string' ? req.body.serviceId : '';
    const mobile = typeof req.body?.mobile === 'string' ? req.body.mobile.trim() : '';
    const address = typeof req.body?.address === 'string' ? req.body.address.trim() : '';
    const formData =
      req.body?.formData && typeof req.body.formData === 'object'
        ? (req.body.formData as Record<string, string>)
        : {};
    const documents = Array.isArray(req.body?.documents) ? req.body.documents : [];
    const consentIds = Array.isArray(req.body?.consentIds)
      ? req.body.consentIds.filter((id: unknown) => typeof id === 'string')
      : [];

    const service = db.services.find((s) => s.id === serviceId);
    if (!service) {
      res.status(404).json({ error: 'Selected government service was not found.' });
      return;
    }

    if (!mobile || !address) {
      res.status(400).json({ error: 'Mobile number and address are required.' });
      return;
    }

    for (const field of service.formFields) {
      const val = typeof formData[field.key] === 'string' ? formData[field.key].trim() : '';
      if (field.required && !val) {
        res.status(400).json({ error: `${field.label} is required.` });
        return;
      }
    }

    if (documents.length === 0) {
      res.status(400).json({ error: 'At least one supporting document must be uploaded or reused.' });
      return;
    }

    // Validate attached documents belong to citizen & reuse consent if reused
    const sanitizedDocs = [];
    for (const docRef of documents) {
      const ownedDoc = db.documents.find(
        (d) => d.id === docRef.documentId && d.citizenId === user.id
      );
      if (!ownedDoc) {
        res.status(400).json({ error: 'Invalid or unauthorized document reference.' });
        return;
      }
      if (docRef.reused && !docRef.reuseConsentConfirmed) {
        res.status(400).json({
          error: `Consent confirmation is required to reuse document "${ownedDoc.name}".`,
        });
        return;
      }
      sanitizedDocs.push({
        documentId: ownedDoc.id,
        name: ownedDoc.name,
        documentType: ownedDoc.documentType,
        reused: Boolean(docRef.reused),
        reuseConsentConfirmed: Boolean(docRef.reuseConsentConfirmed),
      });
    }

    const deptMeta = db.departments.find((d) => d.id === service.departmentId);
    const deptCode = deptMeta?.shortCode || 'GEN';
    const seqNum = 1000 + db.applications.length + Math.floor(Math.random() * 90);
    const applicationId = `GCI-2026-${deptCode}-${seqNum}`;
    const now = new Date().toISOString();

    const verifiedInteropData: StandardizedRecord[] = consentIds
      .map((cid: string) =>
        db.consentRequests.find(
          (c) => c.id === cid && c.citizenId === user.id && c.status === 'Approved' && c.retrievedRecord
        )?.retrievedRecord
      )
      .filter((r: StandardizedRecord | undefined): r is StandardizedRecord => Boolean(r));

    const newApp: Application = {
      id: applicationId,
      citizenId: user.id,
      citizenName: user.name,
      serviceId: service.id,
      serviceName: service.name,
      departmentId: service.departmentId,
      departmentName: service.departmentName,
      submittedAt: now,
      updatedAt: now,
      status: 'Submitted',
      mobile,
      address,
      formData: Object.fromEntries(
        service.formFields.map((f) => [f.key, String(formData[f.key] ?? '').trim()])
      ),
      documents: sanitizedDocs,
      consentIds,
      verifiedInteropData: verifiedInteropData.length > 0 ? verifiedInteropData : undefined,
      timeline: buildTimeline('Submitted', now, now),
    };

    db.applications.unshift(newApp);

    addNotification(db, {
      userId: user.id,
      title: 'Application Submitted',
      message: `Your ${service.name} application (${applicationId}) has been submitted to ${service.departmentName}.`,
      category: 'application',
      relatedId: applicationId,
    });

    // Also notify department officer if one exists
    const deptOfficer = db.users.find(
      (u) => u.role === 'officer' && u.departmentId === service.departmentId
    );
    if (deptOfficer) {
      addNotification(db, {
        userId: deptOfficer.id,
        title: 'New Application Received',
        message: `${user.name} submitted ${service.name} (${applicationId}).`,
        category: 'application',
        relatedId: applicationId,
      });
    }

    saveDatabase(db);
    res.status(201).json({ application: newApp });
  });

  // =========================================================================
  // 5. OFFICER APPLICATION PROCESSING (Role & Department Guarded)
  // =========================================================================
  app.get('/api/officer/documents/:docId', requireAuth, requireRole('officer'), (req: AuthenticatedRequest, res) => {
    const db = loadDatabase();
    const user = req.user!;
    const docId = req.params.docId;

    // Officer may view a document only if it is attached to an application in their department
    const linkedApp = db.applications.find(
      (a) =>
        a.departmentId === user.departmentId &&
        a.documents.some((d) => d.documentId === docId)
    );
    if (!linkedApp) {
      res.status(403).json({ error: 'Access denied to document outside your department queue.' });
      return;
    }

    const doc = db.documents.find((d) => d.id === docId);
    if (!doc) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }
    res.json({ document: doc });
  });

  app.patch(
    '/api/officer/applications/:id/status',
    requireAuth,
    requireRole('officer'),
    (req: AuthenticatedRequest, res) => {
      const db = loadDatabase();
      const user = req.user!;
      const appId = req.params.id;
      const targetApp = db.applications.find((a) => a.id === appId);

      if (!targetApp) {
        res.status(404).json({ error: 'Application not found.' });
        return;
      }

      if (targetApp.departmentId !== user.departmentId) {
        res.status(403).json({
          error: 'You can only process applications assigned to your own department.',
        });
        return;
      }

      const nextStatus = req.body?.status as ApplicationStatus;
      const validStatuses: ApplicationStatus[] = ['Under Verification', 'Approved', 'Rejected'];
      if (!validStatuses.includes(nextStatus)) {
        res.status(400).json({ error: 'Invalid status transition.' });
        return;
      }

      const officerNotes =
        typeof req.body?.officerNotes === 'string' ? req.body.officerNotes.trim() : '';
      const rejectionReason =
        typeof req.body?.rejectionReason === 'string' ? req.body.rejectionReason.trim() : '';

      if (nextStatus === 'Rejected' && !rejectionReason) {
        res.status(400).json({ error: 'Please provide a rejection reason before rejecting.' });
        return;
      }

      const now = new Date().toISOString();
      targetApp.status = nextStatus;
      targetApp.updatedAt = now;
      targetApp.officerNotes = officerNotes || targetApp.officerNotes;
      targetApp.rejectionReason = nextStatus === 'Rejected' ? rejectionReason : undefined;
      targetApp.reviewedBy = `${user.name} (${user.designation || getDepartmentDisplayName(user.departmentId!)})`;
      targetApp.timeline = buildTimeline(
        nextStatus,
        targetApp.submittedAt,
        now,
        nextStatus === 'Rejected' ? rejectionReason : officerNotes
      );

      const notifTitle =
        nextStatus === 'Under Verification'
          ? 'Application Under Verification'
          : nextStatus === 'Approved'
            ? 'Application Approved'
            : 'Application Rejected';

      const notifMessage =
        nextStatus === 'Rejected'
          ? `Your ${targetApp.serviceName} (${targetApp.id}) was rejected: ${rejectionReason}`
          : `Your ${targetApp.serviceName} (${targetApp.id}) status updated to ${nextStatus} by ${targetApp.departmentName}.`;

      addNotification(db, {
        userId: targetApp.citizenId,
        title: notifTitle,
        message: notifMessage,
        category: 'application',
        relatedId: targetApp.id,
      });

      saveDatabase(db);
      res.json({ application: targetApp });
    }
  );

  // =========================================================================
  // 6. CITIZEN DOCUMENTS
  // =========================================================================
  app.get('/api/documents', requireAuth, requireRole('citizen'), (req: AuthenticatedRequest, res) => {
    const db = loadDatabase();
    const docs = db.documents.filter((d) => d.citizenId === req.user!.id);
    res.json({ documents: docs });
  });

  app.post('/api/documents', requireAuth, requireRole('citizen'), (req: AuthenticatedRequest, res) => {
    const db = loadDatabase();
    const user = req.user!;
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const documentType =
      typeof req.body?.documentType === 'string' ? req.body.documentType.trim() : '';
    const fileName = typeof req.body?.fileName === 'string' ? req.body.fileName.trim() : '';
    const fileSizeKb = Number(req.body?.fileSizeKb || 120);
    const mimeType =
      typeof req.body?.mimeType === 'string' ? req.body.mimeType.trim() : 'application/pdf';
    const previewSummary =
      typeof req.body?.previewSummary === 'string' && req.body.previewSummary.trim()
        ? req.body.previewSummary.trim()
        : `Uploaded ${documentType} (${fileName || 'document.pdf'})`;

    if (!name || !documentType) {
      res.status(400).json({ error: 'Document name and document type are required.' });
      return;
    }

    const newDoc: CitizenDocument = {
      id: `doc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      citizenId: user.id,
      name,
      documentType,
      fileName: fileName || `${name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}.pdf`,
      fileSizeKb: Number.isFinite(fileSizeKb) && fileSizeKb > 0 ? Math.round(fileSizeKb) : 140,
      mimeType,
      uploadedAt: new Date().toISOString(),
      previewSummary,
      verifiedSource: 'Citizen Upload (Demo)',
      isDemo: true,
    };

    db.documents.unshift(newDoc);
    saveDatabase(db);
    res.status(201).json({ document: newDoc });
  });

  // =========================================================================
  // 7. CONSENT-BASED DATA SHARING & INTEROPERABILITY GATEWAY
  // =========================================================================
  app.get('/api/consents', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = loadDatabase();
    const user = req.user!;
    if (user.role === 'citizen') {
      const items = db.consentRequests.filter((c) => c.citizenId === user.id);
      res.json({ consents: items });
      return;
    }
    const deptConsents = db.consentRequests.filter(
      (c) =>
        c.requestingDepartmentId === user.departmentId ||
        c.sourceDepartmentId === user.departmentId
    );
    res.json({ consents: deptConsents });
  });

  app.post(
    '/api/consents/request',
    requireAuth,
    requireRole('citizen'),
    (req: AuthenticatedRequest, res) => {
      const db = loadDatabase();
      const user = req.user!;

      const requestingDepartmentId = req.body?.requestingDepartmentId as DepartmentId;
      const sourceDepartmentId = req.body?.sourceDepartmentId as Exclude<
        DepartmentId,
        'employment'
      >;
      const purpose = typeof req.body?.purpose === 'string' ? req.body.purpose.trim() : '';
      const requestedFields = Array.isArray(req.body?.requestedFields)
        ? req.body.requestedFields.filter((f: unknown) => typeof f === 'string')
        : [];
      const linkedServiceId =
        typeof req.body?.linkedServiceId === 'string' ? req.body.linkedServiceId : undefined;

      if (
        !['revenue', 'education', 'social_welfare', 'employment'].includes(requestingDepartmentId) ||
        !['revenue', 'education', 'social_welfare'].includes(sourceDepartmentId)
      ) {
        res.status(400).json({ error: 'Invalid requesting or source department.' });
        return;
      }

      if (!purpose || requestedFields.length === 0) {
        res.status(400).json({ error: 'Purpose and requested fields are required.' });
        return;
      }

      const consent: ConsentRequest = {
        id: `con-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        citizenId: user.id,
        requestingDepartmentId,
        requestingDepartmentName: getDepartmentDisplayName(requestingDepartmentId),
        sourceDepartmentId,
        sourceDepartmentName: getDepartmentDisplayName(sourceDepartmentId),
        requestedFields,
        purpose,
        status: 'Pending',
        createdAt: new Date().toISOString(),
        linkedServiceId,
      };

      db.consentRequests.unshift(consent);
      addNotification(db, {
        userId: user.id,
        title: 'Data-Sharing Request Created',
        message: `${consent.requestingDepartmentName} requested ${requestedFields.join(', ')} from ${consent.sourceDepartmentName}.`,
        category: 'consent',
        relatedId: consent.id,
      });

      saveDatabase(db);
      res.status(201).json({ consent });
    }
  );

  app.post(
    '/api/consents/:id/respond',
    requireAuth,
    requireRole('citizen'),
    async (req: AuthenticatedRequest, res) => {
      const db = loadDatabase();
      const user = req.user!;
      const consent = db.consentRequests.find(
        (c) => c.id === req.params.id && c.citizenId === user.id
      );
      if (!consent) {
        res.status(404).json({ error: 'Consent request not found.' });
        return;
      }

      const decision = req.body?.decision === 'Approved' ? 'Approved' : req.body?.decision === 'Rejected' ? 'Rejected' : null;
      if (!decision) {
        res.status(400).json({ error: 'Decision must be Approved or Rejected.' });
        return;
      }

      const autoFetch = Boolean(req.body?.autoFetch);
      const simulateError = Boolean(req.body?.simulateError);

      consent.status = decision;
      consent.respondedAt = new Date().toISOString();

      addNotification(db, {
        userId: user.id,
        title: `Consent ${decision}`,
        message:
          decision === 'Approved'
            ? `You approved sharing data from ${consent.sourceDepartmentName} with ${consent.requestingDepartmentName}.`
            : `You rejected data sharing from ${consent.sourceDepartmentName} to ${consent.requestingDepartmentName}. No data was retrieved.`,
        category: 'consent',
        relatedId: consent.id,
      });

      if (decision === 'Rejected') {
        db.integrationLogs.unshift({
          id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          transactionId: `TXN-DENIED-${Math.floor(10000 + Math.random() * 89999)}`,
          timestamp: new Date().toISOString(),
          citizenId: user.id,
          citizenName: user.name,
          requestingDepartment: consent.requestingDepartmentName,
          sourceDepartment: consent.sourceDepartmentName,
          endpoint: `/api/mock-depts/${consent.sourceDepartmentId.replace('_', '-')}`,
          consentId: consent.id,
          consentStatus: 'Rejected',
          status: 'BLOCKED_NO_CONSENT',
          latencyMs: 0,
          summary: `Citizen denied consent. ${consent.requestingDepartmentName} was blocked from retrieving ${consent.sourceDepartmentName} records.`,
        });
        saveDatabase(db);
        res.json({ consent, interopResult: null });
        return;
      }

      saveDatabase(db);

      if (autoFetch) {
        const interopResult = await executeInteroperabilityFetch({
          port: PORT,
          citizen: user,
          consentRequest: consent,
          simulateError,
        });
        const refreshedDb = loadDatabase();
        const updatedConsent = refreshedDb.consentRequests.find((c) => c.id === consent.id) || consent;
        res.json({ consent: updatedConsent, interopResult });
        return;
      }

      res.json({ consent, interopResult: null });
    }
  );

  app.post(
    '/api/interop/fetch',
    requireAuth,
    requireRole('citizen'),
    async (req: AuthenticatedRequest, res) => {
      const db = loadDatabase();
      const user = req.user!;
      const consentId = typeof req.body?.consentId === 'string' ? req.body.consentId : '';
      const simulateError = Boolean(req.body?.simulateError);

      const consent = db.consentRequests.find(
        (c) => c.id === consentId && c.citizenId === user.id
      );
      if (!consent) {
        res.status(404).json({ error: 'Consent record not found.' });
        return;
      }

      const result = await executeInteroperabilityFetch({
        port: PORT,
        citizen: user,
        consentRequest: consent,
        simulateError,
      });

      res.status(result.ok ? 200 : result.statusCode).json(result);
    }
  );

  app.get('/api/interop/logs', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = loadDatabase();
    const user = req.user!;
    if (user.role === 'citizen') {
      res.json({
        logs: db.integrationLogs.filter((l) => l.citizenId === user.id),
      });
      return;
    }

    const deptName = user.departmentId ? getDepartmentDisplayName(user.departmentId) : '';
    res.json({
      logs: db.integrationLogs.filter(
        (l) => l.requestingDepartment === deptName || l.sourceDepartment === deptName
      ),
    });
  });

  // =========================================================================
  // 8. NOTIFICATIONS
  // =========================================================================
  app.get('/api/notifications', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = loadDatabase();
    const items = db.notifications.filter((n) => n.userId === req.user!.id);
    res.json({ notifications: items });
  });

  app.post('/api/notifications/:id/read', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = loadDatabase();
    const item = db.notifications.find(
      (n) => n.id === req.params.id && n.userId === req.user!.id
    );
    if (!item) {
      res.status(404).json({ error: 'Notification not found.' });
      return;
    }
    item.read = true;
    saveDatabase(db);
    res.json({ notification: item });
  });

  app.post('/api/notifications/read-all', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = loadDatabase();
    for (const item of db.notifications) {
      if (item.userId === req.user!.id) {
        item.read = true;
      }
    }
    saveDatabase(db);
    res.json({ ok: true });
  });

  // =========================================================================
  // 9. AI GOVERNMENT SERVICE ASSISTANT (Grounded in Portal Catalog)
  // =========================================================================
  app.post('/api/ai/assistant', requireAuth, async (req: AuthenticatedRequest, res) => {
    const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
    const history = Array.isArray(req.body?.history)
      ? req.body.history.filter(
          (h: unknown): h is { role: 'user' | 'model'; text: string } =>
            Boolean(h) &&
            typeof h === 'object' &&
            ((h as { role?: string }).role === 'user' ||
              (h as { role?: string }).role === 'model') &&
            typeof (h as { text?: unknown }).text === 'string'
        )
      : [];

    if (!question) {
      res.status(400).json({ error: 'Please enter a question for the service assistant.' });
      return;
    }

    try {
      const db = loadDatabase();
      const result = await askServiceAssistant({
        question,
        history,
        services: db.services,
      });
      res.json(result);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to reach Gemini service assistant.';
      res.status(502).json({ error: message });
    }
  });

  // =========================================================================
  // 10. VITE MIDDLEWARE (DEV) OR STATIC ASSETS (PROD)
  // =========================================================================
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distPath, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`GovConnect India server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start GovConnect India server:', err);
  process.exit(1);
});
