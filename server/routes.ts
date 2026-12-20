import crypto from 'node:crypto';
import type { Express, NextFunction, Request, Response } from 'express';
import type {
  AppSettings,
  Category,
  FeedbackCategory,
  FeedbackStatus,
  Transaction,
  Trick,
  UserFeedback,
} from '../src/types/index.ts';
import { slugify } from '../src/utils/course.ts';
import {
  asSafeString,
  deriveDisplayName,
  hashPassword,
  isConfiguredAdminEmail,
  isValidEmail,
  serializeUser,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
  type UserDoc,
} from './auth.ts';
import { getCollections, isMongoConfigured } from './db.ts';
import { handleCreateDodoCheckout } from './dodoHandlers.ts';
import {
  SESSION_COOKIE_NAME,
  STATE_COOKIE_NAME,
  consumeOAuthState,
  createOAuthState,
  getAppUrl,
  getRedirectUri,
  isAllowedRequestOrigin,
  renderOAuthCallbackHtml,
} from './oauth.ts';

const GOOGLE_AUTHORIZE_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const GOOGLE_USERINFO_URL = 'https://openidconnect.googleapis.com/v1/userinfo';
const SESSION_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

const VALID_FEEDBACK_CATEGORIES = new Set<FeedbackCategory>(['suggestion', 'issue', 'bug', 'other']);
const VALID_FEEDBACK_STATUSES = new Set<FeedbackStatus>(['new', 'reviewed', 'resolved']);

function isHttpsContext(req: Request): boolean {
  const fwdProto = req.headers['x-forwarded-proto'];
  const proto = Array.isArray(fwdProto) ? fwdProto[0] : fwdProto;
  return Boolean(req.secure || proto === 'https' || getAppUrl(req).startsWith('https://'));
}

function getSessionCookieOptions(req: Request) {
  const secure = isHttpsContext(req);
  return {
    httpOnly: true,
    secure,
    sameSite: (secure ? 'none' : 'lax') as 'none' | 'lax',
    path: '/',
    partitioned: secure,
  };
}

function getStateCookieOptions(req: Request) {
  const secure = isHttpsContext(req);
  return {
    httpOnly: true,
    secure,
    sameSite: (secure ? 'none' : 'lax') as 'none' | 'lax',
    path: '/auth/callback',
    partitioned: secure,
  };
}

function extractSessionToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return bearer;
  }
  const cookieVal = req.cookies?.[SESSION_COOKIE_NAME];
  if (typeof cookieVal === 'string' && cookieVal.trim()) {
    return cookieVal.trim();
  }
  return null;
}

async function resolveCurrentUser(req: Request): Promise<UserDoc | null> {
  if (!isMongoConfigured()) return null;
  const token = extractSessionToken(req);
  const payload = verifySessionToken(token);
  if (!payload) return null;

  const cols = await getCollections();
  const userDoc = await cols.users.findOne({ id: payload.sub });
  if (!userDoc) return null;

  // Promote user to admin if their email is in ADMIN_EMAIL
  if (userDoc.role !== 'admin' && isConfiguredAdminEmail(userDoc.email)) {
    await cols.users.updateOne(
      { id: userDoc.id },
      { $set: { role: 'admin', is_lifetime: true, updated_at: new Date().toISOString() } }
    );
    userDoc.role = 'admin';
    userDoc.is_lifetime = true;
  }

  return userDoc;
}

function enforceCsrf(req: Request, res: Response, next: NextFunction): void {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    next();
    return;
  }
  if (req.path === '/api/dodo/webhook') {
    next();
    return;
  }

  // Bearer token requests with explicit custom header are not vulnerable to cookie CSRF
  const authHeader = req.headers.authorization;
  const requestedWith = req.headers['x-requested-with'];
  if (
    typeof authHeader === 'string' &&
    authHeader.startsWith('Bearer ') &&
    requestedWith === 'MathTricks'
  ) {
    next();
    return;
  }

  if (
    !isAllowedRequestOrigin(
      req.headers.origin,
      req.headers['x-forwarded-host'],
      req.headers.host
    )
  ) {
    res.status(403).json({ error: 'Forbidden origin' });
    return;
  }

  next();
}

function roundUsd(value: number): number {
  return Math.round(value * 100) / 100;
}

function maskLockedTricks(tricks: Trick[], user: UserDoc | null): Trick[] {
  const canWatchAll = Boolean(user && (user.is_lifetime || user.role === 'admin'));
  if (canWatchAll) return tricks;
  return tricks.map((trick) =>
    trick.is_free ? trick : { ...trick, youtube_url: '', correct_answer: '' }
  );
}

function stripMongoId<T extends Record<string, unknown>>(doc: T): Omit<T, '_id'> {
  const copy = { ...doc };
  delete (copy as { _id?: unknown })['_id'];
  return copy;
}

function cleanEnv(name: string): string {
  return (process.env[name] || '').trim().replace(/^["']|["']$/g, '').trim();
}

export function registerApiRoutes(app: Express): void {
  app.use('/api', enforceCsrf);

  // -------------------------------------------------------------------------
  // Public Bootstrap & Health
  // -------------------------------------------------------------------------
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      dbConfigured: isMongoConfigured(),
      googleOAuthEnabled: Boolean(cleanEnv('GOOGLE_CLIENT_ID') && cleanEnv('GOOGLE_CLIENT_SECRET')),
    });
  });

  app.get('/api/bootstrap', async (req, res) => {
    const googleOAuthEnabled = Boolean(
      cleanEnv('GOOGLE_CLIENT_ID') && cleanEnv('GOOGLE_CLIENT_SECRET')
    );
    const dodoPaymentsEnabled = Boolean(
      cleanEnv('DODO_PAYMENTS_API_KEY') && cleanEnv('DODO_PAYMENTS_PRODUCT_ID')
    );

    const lifetimeFallback = Number(process.env['VITE_LIFETIME_PRICE']) || 9;
    const originalFallback = Number(process.env['VITE_ORIGINAL_PRICE']) || 29;
    const defaultSettings: AppSettings = {
      original_price: originalFallback,
      sale_price: lifetimeFallback,
      discount_enabled: lifetimeFallback < originalFallback,
      discount_end_at: null,
      discount_label: 'Special Offer',
    };

    if (!isMongoConfigured()) {
      res.json({
        dbConfigured: false,
        googleOAuthEnabled,
        dodoPaymentsEnabled,
        categories: [],
        tricks: [],
        settings: defaultSettings,
        publicStats: {
          total_lifetime_members: 0,
          total_tricks: 0,
        },
        user: null,
        completedTrickIds: [],
      });
      return;
    }

    try {
      const cols = await getCollections();
      const [userDoc, rawCategories, rawTricks, settingsDoc, totalLifetimeMembers] =
        await Promise.all([
          resolveCurrentUser(req),
          cols.categories.find({}).sort({ sort_order: 1 }).limit(200).toArray(),
          cols.tricks.find({}).sort({ sort_order: 1 }).limit(1000).toArray(),
          cols.appSettings.findOne({ id: 'default' }),
          cols.users.countDocuments({ is_lifetime: true }),
        ]);

      const categories = rawCategories.map((doc) => stripMongoId(doc as unknown as Record<string, unknown>) as unknown as Category);
      const allTricks = rawTricks.map((doc) => stripMongoId(doc as unknown as Record<string, unknown>) as unknown as Trick);
      const visibleTricks = maskLockedTricks(allTricks, userDoc);

      let completedTrickIds: string[] = [];
      if (userDoc) {
        const progressRows = await cols.userProgress
          .find({ user_id: userDoc.id })
          .project({ trick_id: 1 })
          .limit(2000)
          .toArray();
        completedTrickIds = progressRows.map((row) => String(row.trick_id));
      }

      const settings: AppSettings = settingsDoc
        ? {
            original_price: Number(settingsDoc.original_price) || originalFallback,
            sale_price: Number(settingsDoc.sale_price) || lifetimeFallback,
            discount_enabled: Boolean(settingsDoc.discount_enabled),
            discount_end_at: settingsDoc.discount_end_at ? String(settingsDoc.discount_end_at) : null,
            discount_label: String(settingsDoc.discount_label || 'Special Offer'),
            updated_at: settingsDoc.updated_at,
          }
        : defaultSettings;

      res.json({
        dbConfigured: true,
        googleOAuthEnabled,
        dodoPaymentsEnabled,
        categories,
        tricks: visibleTricks,
        settings,
        publicStats: {
          total_lifetime_members: totalLifetimeMembers,
          total_tricks: allTricks.length,
        },
        user: userDoc ? serializeUser(userDoc) : null,
        completedTrickIds,
      });
    } catch (err) {
      console.error('MongoDB bootstrap error:', err);
      res.status(500).json({
        error: 'Unable to connect to MongoDB. Please verify your MONGODB_URI environment variable.',
      });
    }
  });

  // -------------------------------------------------------------------------
  // Auth: Email + Password & Session Status
  // -------------------------------------------------------------------------
  app.post('/api/auth/signup', async (req, res) => {
    if (!isMongoConfigured()) {
      res.status(503).json({ error: 'MongoDB is not configured.' });
      return;
    }

    const email = asSafeString(req.body?.email, 254).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const fullName = asSafeString(req.body?.fullName, 80);

    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'Password must be between 6 and 128 characters.' });
      return;
    }

    try {
      const cols = await getCollections();
      const existing = await cols.users.findOne({ email });
      if (existing) {
        res
          .status(409)
          .json({ error: 'This email is already registered. Please sign in instead.' });
        return;
      }

      const isAdmin = isConfiguredAdminEmail(email);
      const nowIso = new Date().toISOString();
      const newUser: UserDoc = {
        id: crypto.randomUUID(),
        email,
        full_name: deriveDisplayName(email, fullName),
        avatar_url: null,
        role: isAdmin ? 'admin' : 'user',
        is_lifetime: isAdmin,
        has_ebook: false,
        password_hash: hashPassword(password),
        google_sub: null,
        created_at: nowIso,
        updated_at: nowIso,
      };

      await cols.users.insertOne(newUser);
      const token = signSessionToken(newUser.id, newUser.email);
      res.cookie(SESSION_COOKIE_NAME, token, {
        ...getSessionCookieOptions(req),
        maxAge: SESSION_MAX_AGE_MS,
      });

      res.status(201).json({
        user: serializeUser(newUser),
        token,
      });
    } catch (err) {
      console.error('Signup error:', err);
      res.status(500).json({ error: 'Unable to create account right now.' });
    }
  });

  app.post('/api/auth/login', async (req, res) => {
    if (!isMongoConfigured()) {
      res.status(503).json({ error: 'MongoDB is not configured.' });
      return;
    }

    const email = asSafeString(req.body?.email, 254).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!isValidEmail(email) || password.length < 1 || password.length > 128) {
      res.status(400).json({ error: 'Please enter a valid email and password.' });
      return;
    }

    try {
      const cols = await getCollections();
      const userDoc = await cols.users.findOne({ email });
      if (!userDoc || !verifyPassword(password, userDoc.password_hash)) {
        res.status(401).json({
          error: 'Incorrect email or password. Need an account? Switch to the Sign Up tab.',
        });
        return;
      }

      if (userDoc.role !== 'admin' && isConfiguredAdminEmail(userDoc.email)) {
        await cols.users.updateOne(
          { id: userDoc.id },
          { $set: { role: 'admin', is_lifetime: true, updated_at: new Date().toISOString() } }
        );
        userDoc.role = 'admin';
        userDoc.is_lifetime = true;
      }

      const token = signSessionToken(userDoc.id, userDoc.email);
      res.cookie(SESSION_COOKIE_NAME, token, {
        ...getSessionCookieOptions(req),
        maxAge: SESSION_MAX_AGE_MS,
      });

      res.json({
        user: serializeUser(userDoc),
        token,
      });
    } catch (err) {
      console.error('Login error:', err);
      res.status(500).json({ error: 'Unable to sign in right now.' });
    }
  });

  app.post('/api/auth/logout', (req, res) => {
    res.clearCookie(SESSION_COOKIE_NAME, getSessionCookieOptions(req));
    res.json({ ok: true });
  });

  app.get('/api/auth/me', async (req, res) => {
    if (!isMongoConfigured()) {
      res.json({ user: null, completedTrickIds: [] });
      return;
    }

    try {
      const userDoc = await resolveCurrentUser(req);
      if (!userDoc) {
        res.json({ user: null, completedTrickIds: [] });
        return;
      }

      const cols = await getCollections();
      const progressRows = await cols.userProgress
        .find({ user_id: userDoc.id })
        .project({ trick_id: 1 })
        .limit(2000)
        .toArray();

      res.json({
        user: serializeUser(userDoc),
        completedTrickIds: progressRows.map((row) => String(row.trick_id)),
      });
    } catch (err) {
      console.error('Auth me error:', err);
      res.status(500).json({ error: 'Unable to load session.' });
    }
  });

  // -------------------------------------------------------------------------
  // Auth: Google OAuth 2.0 Popup Flow (iframe-safe)
  // -------------------------------------------------------------------------
  app.get('/api/auth/google/url', (req, res) => {
    if (!isMongoConfigured()) {
      res.status(503).json({ error: 'MongoDB is not configured.' });
      return;
    }

    const clientId = cleanEnv('GOOGLE_CLIENT_ID');
    const clientSecret = cleanEnv('GOOGLE_CLIENT_SECRET');
    if (!clientId || !clientSecret) {
      res.status(503).json({
        error:
          'Google Sign-In is not configured yet. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in Settings > Secrets, or sign in with Email & Password.',
      });
      return;
    }

    const { state, nonce } = createOAuthState();
    res.cookie(STATE_COOKIE_NAME, nonce, {
      ...getStateCookieOptions(req),
      maxAge: 10 * 60 * 1000,
    });

    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: getRedirectUri('/auth/callback', req),
      response_type: 'code',
      scope: 'openid email profile',
      prompt: 'select_account',
      state,
    });

    res.json({ url: `${GOOGLE_AUTHORIZE_URL}?${params.toString()}` });
  });

  app.get(['/auth/callback', '/auth/callback/'], async (req, res) => {
    const error = typeof req.query['error'] === 'string' ? req.query['error'] : undefined;
    const code = typeof req.query['code'] === 'string' ? req.query['code'] : undefined;
    const state = typeof req.query['state'] === 'string' ? req.query['state'] : undefined;
    const stateNonce = req.cookies?.[STATE_COOKIE_NAME] as string | undefined;

    res.clearCookie(STATE_COOKIE_NAME, getStateCookieOptions(req));

    if (error || !code || !consumeOAuthState(state, stateNonce)) {
      res
        .status(400)
        .type('html')
        .send(renderOAuthCallbackHtml(false, error || 'Invalid or expired OAuth state'));
      return;
    }

    if (!isMongoConfigured()) {
      res
        .status(500)
        .type('html')
        .send(renderOAuthCallbackHtml(false, 'MongoDB is not configured on the server.'));
      return;
    }

    try {
      const tokenResp = await fetch(GOOGLE_TOKEN_URL, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          grant_type: 'authorization_code',
          client_id: cleanEnv('GOOGLE_CLIENT_ID'),
          client_secret: cleanEnv('GOOGLE_CLIENT_SECRET'),
          code,
          redirect_uri: getRedirectUri('/auth/callback', req),
        }),
      });

      const tokenData = (await tokenResp.json()) as {
        access_token?: string;
        error?: string;
        error_description?: string;
      };
      if (!tokenResp.ok || !tokenData.access_token) {
        throw new Error(
          `OAUTH_TOKEN_ERROR:${tokenData.error || 'unknown'}:${tokenData.error_description || 'Token exchange failed'}`
        );
      }

      const userInfoResp = await fetch(GOOGLE_USERINFO_URL, {
        headers: {
          Authorization: `Bearer ${tokenData.access_token}`,
        },
      });
      const googleUser = (await userInfoResp.json()) as {
        sub?: string;
        email?: string;
        email_verified?: boolean;
        name?: string;
        picture?: string;
      };

      const email = asSafeString(googleUser.email, 254).toLowerCase();
      if (!userInfoResp.ok || !email || !googleUser.email_verified) {
        throw new Error('OAUTH_USERINFO_ERROR:Unable to verify Google account email');
      }

      const cols = await getCollections();
      const nowIso = new Date().toISOString();
      const isAdmin = isConfiguredAdminEmail(email);
      const existingUser = await cols.users.findOne({ email });
      let activeUser: UserDoc;

      if (existingUser) {
        const updateFields: Record<string, unknown> = {
          google_sub: googleUser.sub || existingUser.google_sub || null,
          updated_at: nowIso,
        };
        if (!existingUser.avatar_url && googleUser.picture) {
          updateFields['avatar_url'] = googleUser.picture;
        }
        if (isAdmin && existingUser.role !== 'admin') {
          updateFields['role'] = 'admin';
          updateFields['is_lifetime'] = true;
          existingUser.role = 'admin';
          existingUser.is_lifetime = true;
        }
        await cols.users.updateOne({ id: existingUser.id }, { $set: updateFields });
        activeUser = existingUser;
      } else {
        const newUser: UserDoc = {
          id: crypto.randomUUID(),
          email,
          full_name: deriveDisplayName(email, googleUser.name),
          avatar_url: googleUser.picture || null,
          role: isAdmin ? 'admin' : 'user',
          is_lifetime: isAdmin,
          has_ebook: false,
          password_hash: null,
          google_sub: googleUser.sub || null,
          created_at: nowIso,
          updated_at: nowIso,
        };
        await cols.users.insertOne(newUser);
        activeUser = newUser;
      }

      const token = signSessionToken(activeUser.id, activeUser.email);
      res.cookie(SESSION_COOKIE_NAME, token, {
        ...getSessionCookieOptions(req),
        maxAge: SESSION_MAX_AGE_MS,
      });
      res.type('html').send(renderOAuthCallbackHtml(true));
    } catch (err) {
      console.error('Google OAuth callback error:', err);
      const rawMsg = err instanceof Error ? err.message : '';
      let safeReason = 'Google sign-in could not be completed.';
      if (rawMsg.startsWith('OAUTH_TOKEN_ERROR:')) {
        const [, codePart, descPart] = rawMsg.split(':');
        safeReason = `Google OAuth token error (${codePart}): ${descPart || 'Check GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET.'}`;
      } else if (rawMsg.startsWith('OAUTH_USERINFO_ERROR:')) {
        safeReason = rawMsg.replace('OAUTH_USERINFO_ERROR:', '');
      } else if (
        /mongo|topology|server selection|authentication failed|enotfound|etimedout|econnrefused|uri/i.test(
          rawMsg
        )
      ) {
        safeReason =
          'Database connection failed. Check MONGODB_URI and MongoDB Atlas Network Access (allow 0.0.0.0/0).';
      }
      res
        .status(500)
        .type('html')
        .send(renderOAuthCallbackHtml(false, safeReason));
    }
  });

  // -------------------------------------------------------------------------
  // User Progress & Feedback
  // -------------------------------------------------------------------------
  app.post('/api/progress/toggle', async (req, res) => {
    if (!isMongoConfigured()) {
      res.status(503).json({ error: 'MongoDB is not configured.' });
      return;
    }

    const userDoc = await resolveCurrentUser(req);
    if (!userDoc) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    const trickId = asSafeString(req.body?.trickId, 100);
    if (!trickId) {
      res.status(400).json({ error: 'Invalid trick ID.' });
      return;
    }

    try {
      const cols = await getCollections();
      const existing = await cols.userProgress.findOne({
        user_id: userDoc.id,
        trick_id: trickId,
      });

      if (existing) {
        await cols.userProgress.deleteOne({ user_id: userDoc.id, trick_id: trickId });
        res.json({ completed: false });
      } else {
        await cols.userProgress.insertOne({
          id: crypto.randomUUID(),
          user_id: userDoc.id,
          trick_id: trickId,
          completed_at: new Date().toISOString(),
        });
        res.json({ completed: true });
      }
    } catch (err) {
      console.error('Progress toggle error:', err);
      res.status(500).json({ error: 'Failed to update progress.' });
    }
  });

  app.post('/api/feedback', async (req, res) => {
    if (!isMongoConfigured()) {
      res.status(503).json({ error: 'MongoDB is not configured.' });
      return;
    }

    const categoryRaw = asSafeString(req.body?.category, 32) as FeedbackCategory;
    const category: FeedbackCategory = VALID_FEEDBACK_CATEGORIES.has(categoryRaw)
      ? categoryRaw
      : 'suggestion';
    const message = asSafeString(req.body?.message, 2000);
    if (message.length < 5) {
      res.status(400).json({ error: 'Feedback message must be at least 5 characters.' });
      return;
    }

    try {
      const userDoc = await resolveCurrentUser(req);
      const senderName =
        userDoc?.full_name || asSafeString(req.body?.senderName, 80) || 'Guest';
      const senderEmail =
        userDoc?.email || asSafeString(req.body?.senderEmail, 254).toLowerCase();
      const pagePath = asSafeString(req.body?.pagePath, 200) || '/';

      const doc: UserFeedback = {
        id: crypto.randomUUID(),
        user_id: userDoc?.id ?? null,
        sender_name: senderName,
        sender_email: senderEmail,
        category,
        message,
        page_path: pagePath,
        status: 'new',
        created_at: new Date().toISOString(),
      };

      const cols = await getCollections();
      await cols.userFeedback.insertOne(doc);
      res.status(201).json({ feedback: doc });
    } catch (err) {
      console.error('Submit feedback error:', err);
      res.status(500).json({ error: 'Failed to submit feedback.' });
    }
  });

  // -------------------------------------------------------------------------
  // Dodo Payments Checkout (Webhook is mounted before express.json in server.ts)
  // -------------------------------------------------------------------------
  app.post('/api/dodo/create-checkout', (req, res) => {
    void handleCreateDodoCheckout(req, res);
  });

  // -------------------------------------------------------------------------
  // Admin-Only Routes (strict server-side role === 'admin' verification)
  // -------------------------------------------------------------------------
  async function requireAdmin(req: Request, res: Response): Promise<UserDoc | null> {
    if (!isMongoConfigured()) {
      res.status(503).json({ error: 'MongoDB is not configured.' });
      return null;
    }
    const userDoc = await resolveCurrentUser(req);
    if (!userDoc || userDoc.role !== 'admin') {
      res.status(403).json({ error: 'Admin privileges required.' });
      return null;
    }
    return userDoc;
  }

  app.get('/api/admin/overview', async (req, res) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;

    try {
      const cols = await getCollections();
      const [rawMembers, rawTransactions, rawFeedbacks] = await Promise.all([
        cols.users.find({}).sort({ created_at: -1 }).limit(1000).toArray(),
        cols.transactions.find({}).sort({ created_at: -1 }).limit(1000).toArray(),
        cols.userFeedback.find({}).sort({ created_at: -1 }).limit(500).toArray(),
      ]);

      const members = rawMembers.map(serializeUser);
      const userMap = new Map(members.map((m) => [m.id, m]));

      const transactions: Transaction[] = rawTransactions.map((row) => {
        const clean = stripMongoId(row as unknown as Record<string, unknown>);
        const owner = userMap.get(String(clean['user_id']));
        return {
          id: String(clean['id']),
          order_id: String(clean['order_id']),
          user_id: String(clean['user_id']),
          amount: Number(clean['amount']),
          payment_type: clean['payment_type'] ? String(clean['payment_type']) : null,
          status: clean['status'] as Transaction['status'],
          includes_ebook: Boolean(clean['includes_ebook']),
          utm_source: clean['utm_source'] ? String(clean['utm_source']) : null,
          utm_campaign: clean['utm_campaign'] ? String(clean['utm_campaign']) : null,
          utm_content: clean['utm_content'] ? String(clean['utm_content']) : null,
          referrer_id: clean['referrer_id'] ? String(clean['referrer_id']) : null,
          created_at: String(clean['created_at']),
          user_name: owner?.full_name || 'User',
          user_email: owner?.email || '-',
        };
      });

      const feedbacks = rawFeedbacks.map(
        (doc) => stripMongoId(doc as unknown as Record<string, unknown>) as unknown as UserFeedback
      );

      res.json({ members, transactions, feedbacks });
    } catch (err) {
      console.error('Admin overview error:', err);
      res.status(500).json({ error: 'Failed to load admin overview.' });
    }
  });

  app.put('/api/admin/settings', async (req, res) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;

    const originalPrice = Math.max(1, roundUsd(Number(req.body?.original_price) || 29));
    const salePrice = Math.max(1, roundUsd(Number(req.body?.sale_price) || 9));
    const discountEnabled = Boolean(req.body?.discount_enabled);
    const rawEndAt = asSafeString(req.body?.discount_end_at, 64);
    const parsedEndAt = rawEndAt && !Number.isNaN(Date.parse(rawEndAt))
      ? new Date(rawEndAt).toISOString()
      : null;
    const discountLabel = asSafeString(req.body?.discount_label, 80) || 'Special Offer';
    const updatedAt = new Date().toISOString();

    try {
      const cols = await getCollections();
      await cols.appSettings.updateOne(
        { id: 'default' },
        {
          $set: {
            id: 'default',
            original_price: originalPrice,
            sale_price: salePrice,
            discount_enabled: discountEnabled,
            discount_end_at: parsedEndAt,
            discount_label: discountLabel,
            updated_at: updatedAt,
          },
        },
        { upsert: true }
      );

      res.json({
        settings: {
          original_price: originalPrice,
          sale_price: salePrice,
          discount_enabled: discountEnabled,
          discount_end_at: parsedEndAt,
          discount_label: discountLabel,
          updated_at: updatedAt,
        } satisfies AppSettings,
      });
    } catch (err) {
      console.error('Update settings error:', err);
      res.status(500).json({ error: 'Failed to save pricing settings.' });
    }
  });

  app.post('/api/admin/categories', async (req, res) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;

    const name = asSafeString(req.body?.name, 120);
    if (!name) {
      res.status(400).json({ error: 'Category name is required.' });
      return;
    }

    try {
      const cols = await getCollections();
      const existingCats = await cols.categories.find({}).toArray();
      const nextOrder = existingCats.reduce((max, c) => Math.max(max, c.sort_order), 0) + 1;
      const baseSlug = slugify(name) || `module-${Date.now()}`;
      const uniqueSlug = existingCats.some((c) => c.slug === baseSlug)
        ? `${baseSlug}-${Date.now().toString().slice(-4)}`
        : baseSlug;

      const created: Category = {
        id: crypto.randomUUID(),
        name,
        slug: uniqueSlug,
        sort_order: nextOrder,
        created_at: new Date().toISOString(),
      };
      await cols.categories.insertOne(created);
      res.status(201).json({ category: created });
    } catch (err) {
      console.error('Create category error:', err);
      res.status(500).json({ error: 'Failed to create category.' });
    }
  });

  app.patch('/api/admin/categories/:id', async (req, res) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;

    const id = asSafeString(req.params['id'], 100);
    if (!id) {
      res.status(400).json({ error: 'Invalid category ID.' });
      return;
    }

    const updates: Partial<Category> = {};
    if (req.body?.name !== undefined) {
      const name = asSafeString(req.body.name, 120);
      if (!name) {
        res.status(400).json({ error: 'Category name cannot be empty.' });
        return;
      }
      updates.name = name;
      updates.slug = slugify(name) || `module-${Date.now()}`;
    }
    if (req.body?.sort_order !== undefined && Number.isFinite(Number(req.body.sort_order))) {
      updates.sort_order = Number(req.body.sort_order);
    }

    try {
      const cols = await getCollections();
      await cols.categories.updateOne({ id }, { $set: updates });
      res.json({ ok: true, updates });
    } catch (err) {
      console.error('Update category error:', err);
      res.status(500).json({ error: 'Failed to update category.' });
    }
  });

  app.delete('/api/admin/categories/:id', async (req, res) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;

    const id = asSafeString(req.params['id'], 100);
    if (!id) {
      res.status(400).json({ error: 'Invalid category ID.' });
      return;
    }

    try {
      const cols = await getCollections();
      const trickCount = await cols.tricks.countDocuments({ category_id: id });
      if (trickCount > 0) {
        res.status(400).json({
          error: `This category still contains ${trickCount} trick${trickCount === 1 ? '' : 's'}. Move or delete them first.`,
        });
        return;
      }
      await cols.categories.deleteOne({ id });
      res.json({ ok: true });
    } catch (err) {
      console.error('Delete category error:', err);
      res.status(500).json({ error: 'Failed to delete category.' });
    }
  });

  app.post('/api/admin/tricks', async (req, res) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;

    const categoryId = asSafeString(req.body?.category_id, 100);
    const title = asSafeString(req.body?.title, 200);
    const description = asSafeString(req.body?.description, 2000);
    const youtubeUrl = asSafeString(req.body?.youtube_url, 500);
    const correctAnswer = asSafeString(req.body?.correct_answer, 200);
    const isFree = Boolean(req.body?.is_free);

    if (!categoryId || !title || !youtubeUrl) {
      res.status(400).json({ error: 'Category, title, and YouTube URL are required.' });
      return;
    }

    try {
      const cols = await getCollections();
      const catTricks = await cols.tricks.find({ category_id: categoryId }).toArray();
      const maxOrder = catTricks.reduce((max, t) => Math.max(max, t.sort_order), 0);
      const sortOrder =
        req.body?.sort_order !== undefined && Number.isFinite(Number(req.body.sort_order))
          ? Number(req.body.sort_order)
          : maxOrder + 1;

      const created: Trick = {
        id: crypto.randomUUID(),
        category_id: categoryId,
        title,
        description,
        youtube_url: youtubeUrl,
        is_free: isFree,
        sort_order: sortOrder,
        correct_answer: correctAnswer,
        created_at: new Date().toISOString(),
      };
      await cols.tricks.insertOne(created);
      res.status(201).json({ trick: created });
    } catch (err) {
      console.error('Create trick error:', err);
      res.status(500).json({ error: 'Failed to create trick.' });
    }
  });

  app.post('/api/admin/tricks/bulk', async (req, res) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;

    const items = Array.isArray(req.body?.items) ? req.body.items : [];
    if (items.length === 0 || items.length > 500) {
      res.status(400).json({ error: 'Provide between 1 and 500 tricks to import.' });
      return;
    }

    try {
      const cols = await getCollections();
      const existingCats = await cols.categories.find({}).toArray();
      const existingTricks = await cols.tricks.find({}).toArray();

      const categoryByKey = new Map<string, Category>();
      const usedSlugs = new Set<string>();
      let nextCatOrder = 1;
      for (const cat of existingCats) {
        categoryByKey.set(cat.name.trim().toLowerCase(), cat);
        usedSlugs.add(cat.slug);
        if (cat.sort_order >= nextCatOrder) nextCatOrder = cat.sort_order + 1;
      }

      const newCategories: Category[] = [];
      const nowIso = new Date().toISOString();

      for (const rawItem of items) {
        const cleanCat = asSafeString(rawItem?.categoryName, 120);
        const key = cleanCat.toLowerCase();
        if (cleanCat && !categoryByKey.has(key)) {
          const baseSlug = slugify(cleanCat) || `module-${Date.now()}`;
          let uniqueSlug = baseSlug;
          let suffix = 2;
          while (usedSlugs.has(uniqueSlug)) {
            uniqueSlug = `${baseSlug}-${suffix}`;
            suffix += 1;
          }
          usedSlugs.add(uniqueSlug);
          const createdCat: Category = {
            id: crypto.randomUUID(),
            name: cleanCat,
            slug: uniqueSlug,
            sort_order: nextCatOrder,
            created_at: nowIso,
          };
          nextCatOrder += 1;
          categoryByKey.set(key, createdCat);
          newCategories.push(createdCat);
        }
      }

      if (newCategories.length > 0) {
        await cols.categories.insertMany(newCategories);
      }

      const catMaxOrder = new Map<string, number>();
      for (const t of existingTricks) {
        const prev = catMaxOrder.get(t.category_id) ?? 0;
        if (t.sort_order > prev) catMaxOrder.set(t.category_id, t.sort_order);
      }

      const fallbackCatId = existingCats[0]?.id ?? newCategories[0]?.id ?? '';
      const newTricks: Trick[] = [];

      for (const rawItem of items) {
        const title = asSafeString(rawItem?.title, 200);
        const youtubeUrl = asSafeString(rawItem?.youtubeUrl, 500);
        if (!title || !youtubeUrl) continue;

        const catKey = asSafeString(rawItem?.categoryName, 120).toLowerCase();
        const targetCategoryId = categoryByKey.get(catKey)?.id ?? fallbackCatId;
        const currentMax = catMaxOrder.get(targetCategoryId) ?? 0;
        const resolvedOrder =
          rawItem?.sortOrder !== undefined && Number.isFinite(Number(rawItem.sortOrder))
            ? Number(rawItem.sortOrder)
            : currentMax + 1;
        if (resolvedOrder > currentMax) catMaxOrder.set(targetCategoryId, resolvedOrder);

        newTricks.push({
          id: crypto.randomUUID(),
          category_id: targetCategoryId,
          title,
          description: '',
          youtube_url: youtubeUrl,
          is_free: Boolean(rawItem?.isFree),
          sort_order: resolvedOrder,
          correct_answer: asSafeString(rawItem?.correctAnswer, 200),
          created_at: nowIso,
        });
      }

      if (newTricks.length > 0) {
        await cols.tricks.insertMany(newTricks);
      }

      res.status(201).json({
        createdCategories: newCategories,
        createdTricks: newTricks,
      });
    } catch (err) {
      console.error('Bulk import tricks error:', err);
      res.status(500).json({ error: 'Failed to import tricks.' });
    }
  });

  app.patch('/api/admin/tricks/:id', async (req, res) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;

    const id = asSafeString(req.params['id'], 100);
    if (!id) {
      res.status(400).json({ error: 'Invalid trick ID.' });
      return;
    }

    const clean: Partial<Trick> = {};
    if (req.body?.category_id !== undefined) clean.category_id = asSafeString(req.body.category_id, 100);
    if (req.body?.title !== undefined) clean.title = asSafeString(req.body.title, 200);
    if (req.body?.description !== undefined) clean.description = asSafeString(req.body.description, 2000);
    if (req.body?.youtube_url !== undefined) clean.youtube_url = asSafeString(req.body.youtube_url, 500);
    if (req.body?.is_free !== undefined) clean.is_free = Boolean(req.body.is_free);
    if (req.body?.sort_order !== undefined && Number.isFinite(Number(req.body.sort_order))) {
      clean.sort_order = Number(req.body.sort_order);
    }
    if (req.body?.correct_answer !== undefined) {
      clean.correct_answer = asSafeString(req.body.correct_answer, 200);
    }

    try {
      const cols = await getCollections();
      await cols.tricks.updateOne({ id }, { $set: clean });
      res.json({ ok: true, updates: clean });
    } catch (err) {
      console.error('Update trick error:', err);
      res.status(500).json({ error: 'Failed to update trick.' });
    }
  });

  app.delete('/api/admin/tricks/:id', async (req, res) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;

    const id = asSafeString(req.params['id'], 100);
    if (!id) {
      res.status(400).json({ error: 'Invalid trick ID.' });
      return;
    }

    try {
      const cols = await getCollections();
      await cols.tricks.deleteOne({ id });
      await cols.userProgress.deleteMany({ trick_id: id });
      res.json({ ok: true });
    } catch (err) {
      console.error('Delete trick error:', err);
      res.status(500).json({ error: 'Failed to delete trick.' });
    }
  });

  app.patch('/api/admin/members/:id/lifetime', async (req, res) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;

    const id = asSafeString(req.params['id'], 100);
    if (!id) {
      res.status(400).json({ error: 'Invalid member ID.' });
      return;
    }
    const isLifetime = Boolean(req.body?.is_lifetime);

    try {
      const cols = await getCollections();
      await cols.users.updateOne(
        { id },
        { $set: { is_lifetime: isLifetime, updated_at: new Date().toISOString() } }
      );
      res.json({ ok: true, is_lifetime: isLifetime });
    } catch (err) {
      console.error('Toggle member lifetime error:', err);
      res.status(500).json({ error: 'Failed to update member status.' });
    }
  });

  app.patch('/api/admin/feedback/:id', async (req, res) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;

    const id = asSafeString(req.params['id'], 100);
    const status = asSafeString(req.body?.status, 32) as FeedbackStatus;
    if (!id || !VALID_FEEDBACK_STATUSES.has(status)) {
      res.status(400).json({ error: 'Invalid feedback ID or status.' });
      return;
    }

    try {
      const cols = await getCollections();
      await cols.userFeedback.updateOne({ id }, { $set: { status } });
      res.json({ ok: true, status });
    } catch (err) {
      console.error('Update feedback status error:', err);
      res.status(500).json({ error: 'Failed to update feedback status.' });
    }
  });

  app.delete('/api/admin/feedback/:id', async (req, res) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;

    const id = asSafeString(req.params['id'], 100);
    if (!id) {
      res.status(400).json({ error: 'Invalid feedback ID.' });
      return;
    }

    try {
      const cols = await getCollections();
      await cols.userFeedback.deleteOne({ id });
      res.json({ ok: true });
    } catch (err) {
      console.error('Delete feedback error:', err);
      res.status(500).json({ error: 'Failed to delete feedback.' });
    }
  });
}
