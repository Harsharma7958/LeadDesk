# Part 3 - Bug hunt

The code under review:

```js
app.post('/api/login', async (req, res) => {
  const user = await db.users.findOne({ email: req.body.email, password: req.body.password });
  if (user) {
    res.cookie('auth', user._id);
    return res.json({ ok: true, user });
  }
  res.json({ ok: false, error: 'Wrong password for ' + req.body.email });
});
```

## Problems found

| # | Problem | Why it matters (one line) |
|---|---------|---------------------------|
| 1 | Passwords are compared in plain text inside the query | Passwords must be stored as bcrypt/argon2 hashes and checked with `bcrypt.compare`; a database leak currently exposes every password. |
| 2 | NoSQL injection: `req.body.email` and `password` are used unchecked | Sending `{"email":{"$ne":null},"password":{"$ne":null}}` matches the first user, so anyone can log in without a password. |
| 3 | No input validation (missing, wrong type, huge) | A missing field becomes `null`/`undefined` in the query and can match unexpected users; validate that both are strings of sensible length. |
| 4 | Cookie `auth=user._id` is unsigned and predictable | Anyone can set that cookie to a known or guessed id and become that user; use a random session id (or signed token) stored server-side. |
| 5 | Cookie has no `httpOnly`, `secure`, `sameSite` or expiry | JavaScript (XSS) can steal it, it travels over plain HTTP, it is sent on cross-site requests (CSRF) and never expires. |
| 6 | The whole `user` document is returned | It leaks the password (hash) and other private fields; return only `id` and `email`. |
| 7 | Error message says "Wrong password for <email>" | It confirms the account exists (user enumeration) and reflects raw input, which is an XSS risk if the page renders it; use one generic message. |
| 8 | Failed login returns HTTP 200 | Clients, logs and monitoring treat it as success; use `401`. |
| 9 | No rate limit or lockout | Attackers can try unlimited passwords; limit attempts per IP and per account. |
| 10 | No `try/catch` around the `await` | A database error becomes an unhandled rejection (hung request or crash on Express 4) and can leak details; catch and return a safe 500. |
| 11 | Timing differs between "unknown email" and "wrong password" | Attackers can still discover valid emails; compare against a dummy hash when the user does not exist. |

## Fixed version

```js
import bcrypt from 'bcrypt';
import crypto from 'node:crypto';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(1).max(200),
});

// At most 10 attempts per IP per 15 minutes.
const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 10 });

// Used so "no such user" takes as long as "wrong password".
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 12);

app.post('/api/login', loginLimiter, async (req, res) => {
  try {
    const parsed = loginSchema.safeParse(req.body);               // fixes 2, 3
    if (!parsed.success) {
      return res.status(400).json({ ok: false, error: 'Invalid email or password' });
    }
    const { email, password } = parsed.data;

    const user = await db.users.findOne({ email });               // password is NOT in the query (fixes 1)
    const passwordOk = await bcrypt.compare(password, user ? user.passwordHash : DUMMY_HASH); // fixes 1, 11

    if (!user || !passwordOk) {
      return res.status(401).json({ ok: false, error: 'Invalid email or password' }); // fixes 7, 8
    }

    const sessionId = crypto.randomBytes(32).toString('hex');      // fixes 4
    await db.sessions.insertOne({
      _id: sessionId,
      userId: user._id,
      expiresAt: new Date(Date.now() + 8 * 60 * 60 * 1000),
    });

    res.cookie('sid', sessionId, {                                 // fixes 5
      httpOnly: true,
      secure: true,
      sameSite: 'strict',
      maxAge: 8 * 60 * 60 * 1000,
    });
    return res.json({ ok: true, user: { id: user._id, email: user.email } }); // fixes 6
  } catch (err) {                                                  // fixes 10
    console.error(err);
    return res.status(500).json({ ok: false, error: 'Something went wrong' });
  }
});
```
