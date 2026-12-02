import express from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import db, { initDatabase } from './server/db.ts';
import {
  createSessionToken,
  hashPassword,
  requireAuth,
  verifyPassword,
  type AuthenticatedRequest,
} from './server/auth.ts';

initDatabase();

const app = express();
app.use(express.json({ limit: '6mb' }));

// ---------- AUTH & BOOTSTRAP ROUTES ----------

app.get('/api/auth/status', (_req, res) => {
  const row = db.prepare('SELECT COUNT(*) as count FROM users').get() as { count: number };
  const hasEnvAdmin = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
  res.json({
    needsBootstrap: row.count === 0 && !hasEnvAdmin,
    hasEnvAdmin,
  });
});

app.post('/api/auth/bootstrap', (req, res) => {
  const row = db.prepare('SELECT COUNT(*) as count FROM users').get() as { count: number };
  const envPasscode = process.env.ADMIN_PASSCODE?.trim();
  if (row.count > 0 || envPasscode) {
    res.status(403).json({ error: 'Akun administrator sudah diaktifkan. Silakan login.' });
    return;
  }

  const username = String(req.body?.username || '').trim();
  const fullName = String(req.body?.full_name || '').trim();
  const password = String(req.body?.password || '');

  if (username.length < 3 || fullName.length < 2 || password.length < 6) {
    res.status(400).json({ error: 'ID Pengguna minimal 3 karakter, Nama minimal 2 karakter, dan Kata Sandi minimal 6 karakter.' });
    return;
  }

  const passwordHash = hashPassword(password);
  const info = db.prepare(`
    INSERT INTO users (username, password_hash, full_name, role, status, photo)
    VALUES (?, ?, ?, 'Administrator', 'Aktif', '')
  `).run(username, passwordHash, fullName);

  const user = db.prepare(
    'SELECT id, username, full_name, role, status, photo, created_at FROM users WHERE id = ?'
  ).get(info.lastInsertRowid) as {
    id: number;
    username: string;
    full_name: string;
    role: string;
    status: string;
    photo: string;
    created_at: string;
  };

  const token = createSessionToken({ userId: user.id, username: user.username, role: user.role });
  res.status(201).json({ token, user });
});

app.post('/api/auth/login', (req, res) => {
  const username = String(req.body?.username || '').trim();
  const password = String(req.body?.password || '');

  if (!username || !password) {
    res.status(400).json({ error: 'Masukkan ID Pengguna dan Kata Sandi.' });
    return;
  }

  const envPasscode = process.env.ADMIN_PASSCODE?.trim();
  if (envPasscode && username.toLowerCase() === 'admin' && password === envPasscode) {
    let adminUser = db.prepare(
      'SELECT id, username, full_name, role, status, photo, created_at FROM users WHERE username = ?'
    ).get('admin') as
      | { id: number; username: string; full_name: string; role: string; status: string; photo: string; created_at: string }
      | undefined;

    if (!adminUser) {
      const info = db.prepare(`
        INSERT INTO users (username, password_hash, full_name, role, status, photo)
        VALUES ('admin', ?, 'Administrator SMK YABOS', 'Administrator', 'Aktif', '')
      `).run(hashPassword(envPasscode));
      adminUser = db.prepare(
        'SELECT id, username, full_name, role, status, photo, created_at FROM users WHERE id = ?'
      ).get(info.lastInsertRowid) as typeof adminUser;
    }

    const token = createSessionToken({
      userId: adminUser!.id,
      username: adminUser!.username,
      role: adminUser!.role,
    });
    res.json({ token, user: adminUser });
    return;
  }

  const userRow = db.prepare(
    'SELECT id, username, password_hash, full_name, role, status, photo, created_at FROM users WHERE username = ?'
  ).get(username) as
    | {
        id: number;
        username: string;
        password_hash: string;
        full_name: string;
        role: string;
        status: string;
        photo: string;
        created_at: string;
      }
    | undefined;

  if (!userRow || !verifyPassword(password, userRow.password_hash)) {
    res.status(401).json({ error: 'ID Pengguna atau Kata Sandi salah.' });
    return;
  }

  if (userRow.status !== 'Aktif') {
    res.status(403).json({ error: 'Akun Anda sedang dinonaktifkan. Hubungi Administrator.' });
    return;
  }

  const token = createSessionToken({ userId: userRow.id, username: userRow.username, role: userRow.role });
  const { password_hash: _ignored, ...safeUser } = userRow;
  res.json({ token, user: safeUser });
});

app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = db.prepare(
    'SELECT id, username, full_name, role, status, photo, created_at FROM users WHERE id = ?'
  ).get(req.authUser!.userId);
  if (!user) {
    res.status(404).json({ error: 'Akun tidak ditemukan.' });
    return;
  }
  res.json({ user });
});

// ---------- DASHBOARD SUMMARY ----------

app.get('/api/dashboard', requireAuth, (_req, res) => {
  const totalStudents = (db.prepare("SELECT COUNT(*) as c FROM students WHERE status_siswa = 'AKTIF'").get() as { c: number }).c;
  const atphCount = (db.prepare("SELECT COUNT(*) as c FROM students WHERE status_siswa = 'AKTIF' AND jurusan LIKE '%ATPH%'").get() as { c: number }).c;
  const tsmCount = (db.prepare("SELECT COUNT(*) as c FROM students WHERE status_siswa = 'AKTIF' AND jurusan LIKE '%TSM%'").get() as { c: number }).c;
  const activeTeachers = (db.prepare("SELECT COUNT(*) as c FROM teachers WHERE status_guru = 'Aktif'").get() as { c: number }).c;
  const totalPaid = (db.prepare("SELECT COALESCE(SUM(paid_amount), 0) as s FROM payments WHERE status = 'LUNAS'").get() as { s: number }).s;
  const totalUnpaid = (db.prepare("SELECT COALESCE(SUM(amount), 0) as s FROM payments WHERE status = 'BELUM BAYAR'").get() as { s: number }).s;
  const unpaidCount = (db.prepare("SELECT COUNT(*) as c FROM payments WHERE status = 'BELUM BAYAR'").get() as { c: number }).c;
  const mailInCount = (db.prepare("SELECT COUNT(*) as c FROM mail_logs WHERE type = 'MASUK'").get() as { c: number }).c;
  const mailOutCount = (db.prepare("SELECT COUNT(*) as c FROM mail_logs WHERE type = 'KELUAR'").get() as { c: number }).c;

  const recentPayments = db.prepare(`
    SELECT p.*, s.nama as student_name, s.nisn as student_nisn, s.kelas as student_kelas, s.jurusan as student_jurusan
    FROM payments p
    JOIN students s ON s.id = p.student_id
    ORDER BY p.id DESC
    LIMIT 6
  `).all();

  const reminders = db.prepare('SELECT * FROM reminders ORDER BY is_done ASC, date_str ASC, id DESC').all();

  res.json({
    stats: {
      totalStudents,
      atphCount,
      tsmCount,
      activeTeachers,
      totalPaid,
      totalUnpaid,
      unpaidCount,
      mailInCount,
      mailOutCount,
    },
    recentPayments,
    reminders,
  });
});

// ---------- REMINDERS ----------

app.post('/api/reminders', requireAuth, (req, res) => {
  const title = String(req.body?.title || '').trim();
  const date_str = String(req.body?.date_str || '').trim();
  const category = String(req.body?.category || 'Administrasi').trim();
  if (!title || !date_str) {
    res.status(400).json({ error: 'Judul dan tanggal pengingat wajib diisi.' });
    return;
  }
  const info = db.prepare('INSERT INTO reminders (title, date_str, category, is_done) VALUES (?, ?, ?, 0)').run(title, date_str, category);
  const created = db.prepare('SELECT * FROM reminders WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json(created);
});

app.patch('/api/reminders/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM reminders WHERE id = ?').get(id) as { is_done: number } | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Pengingat tidak ditemukan.' });
    return;
  }
  const nextDone = req.body?.is_done !== undefined ? (req.body.is_done ? 1 : 0) : existing.is_done ? 0 : 1;
  db.prepare('UPDATE reminders SET is_done = ? WHERE id = ?').run(nextDone, id);
  res.json(db.prepare('SELECT * FROM reminders WHERE id = ?').get(id));
});

app.delete('/api/reminders/:id', requireAuth, (req, res) => {
  db.prepare('DELETE FROM reminders WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

// ---------- STUDENTS ----------

function parseStudentRow(row: Record<string, unknown>) {
  let docs = {
    ijazah_smp: false,
    kartu_keluarga: false,
    ktp_ortu: false,
    akta_kelahiran: false,
    formulir: false,
  };
  try {
    const parsed = JSON.parse(String(row.dokumen_pendaftaran || '{}'));
    docs = {
      ijazah_smp: Boolean(parsed.ijazah_smp),
      kartu_keluarga: Boolean(parsed.kartu_keluarga),
      ktp_ortu: Boolean(parsed.ktp_ortu),
      akta_kelahiran: Boolean(parsed.akta_kelahiran),
      formulir: Boolean(parsed.formulir),
    };
  } catch {
    // keep default false flags
  }
  return { ...row, dokumen_pendaftaran: docs };
}

function serializeDokumen(input: unknown): string {
  const obj = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  return JSON.stringify({
    ijazah_smp: Boolean(obj.ijazah_smp),
    kartu_keluarga: Boolean(obj.kartu_keluarga),
    ktp_ortu: Boolean(obj.ktp_ortu),
    akta_kelahiran: Boolean(obj.akta_kelahiran),
    formulir: Boolean(obj.formulir),
  });
}

app.get('/api/students', requireAuth, (req, res) => {
  const q = String(req.query.q || '').trim();
  const jurusan = String(req.query.jurusan || '').trim();
  const status = String(req.query.status || '').trim();

  const conditions: string[] = [];
  const params: unknown[] = [];

  if (q) {
    conditions.push('(s.nama LIKE ? OR s.nisn LIKE ? OR s.nipd LIKE ? OR s.kelas LIKE ?)');
    const like = `%${q}%`;
    params.push(like, like, like, like);
  }
  if (jurusan) {
    conditions.push('s.jurusan = ?');
    params.push(jurusan);
  }
  if (status) {
    conditions.push('s.status_siswa = ?');
    params.push(status);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const rows = db.prepare(`
    SELECT s.*,
      COALESCE((SELECT COUNT(*) FROM payments p WHERE p.student_id = s.id AND p.status = 'BELUM BAYAR'), 0) as unpaid_count,
      COALESCE((SELECT SUM(p.amount) FROM payments p WHERE p.student_id = s.id AND p.status = 'BELUM BAYAR'), 0) as unpaid_total
    FROM students s
    ${whereClause}
    ORDER BY s.id DESC
  `).all(...params) as Record<string, unknown>[];

  res.json(rows.map(parseStudentRow));
});

app.get('/api/students/:id/bills', requireAuth, (req, res) => {
  const studentId = Number(req.params.id);
  const student = db.prepare('SELECT * FROM students WHERE id = ?').get(studentId) as Record<string, unknown> | undefined;
  if (!student) {
    res.status(404).json({ error: 'Siswa tidak ditemukan.' });
    return;
  }
  const bills = db.prepare(`
    SELECT p.*, s.nama as student_name, s.nisn as student_nisn, s.nipd as student_nipd, s.kelas as student_kelas, s.jurusan as student_jurusan
    FROM payments p
    JOIN students s ON s.id = p.student_id
    WHERE p.student_id = ?
    ORDER BY CASE WHEN p.status = 'BELUM BAYAR' THEN 0 ELSE 1 END, p.id DESC
  `).all(studentId);
  res.json({ student: parseStudentRow(student), bills });
});

app.post('/api/students', requireAuth, (req, res) => {
  const body = req.body || {};
  const nisn = String(body.nisn || '').trim();
  const nama = String(body.nama || '').trim();
  const jurusan = String(body.jurusan || '').trim();
  const kelas = String(body.kelas || '').trim();

  if (!nisn || !nama || !jurusan || !kelas) {
    res.status(400).json({ error: 'NISN, Nama, Jurusan, dan Kelas wajib diisi.' });
    return;
  }

  try {
    const info = db.prepare(`
      INSERT INTO students (
        nisn, nipd, nama, jurusan, kelas, tempat_lahir, tanggal_lahir, alamat,
        nama_ayah, nama_ibu, no_telepon, asal_sekolah, tahun_masuk, tahun_lulus, status_siswa, foto, dokumen_pendaftaran
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      nisn,
      String(body.nipd || '').trim(),
      nama,
      jurusan,
      kelas,
      String(body.tempat_lahir || '').trim(),
      String(body.tanggal_lahir || '').trim(),
      String(body.alamat || '').trim(),
      String(body.nama_ayah || '').trim(),
      String(body.nama_ibu || '').trim(),
      String(body.no_telepon || '').trim(),
      String(body.asal_sekolah || '').trim(),
      String(body.tahun_masuk || '').trim(),
      String(body.tahun_lulus || '').trim(),
      String(body.status_siswa || 'AKTIF').trim(),
      String(body.foto || ''),
      serializeDokumen(body.dokumen_pendaftaran)
    );
    const created = db.prepare('SELECT * FROM students WHERE id = ?').get(info.lastInsertRowid) as Record<string, unknown>;
    res.status(201).json(parseStudentRow(created));
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : '';
    if (msg.includes('UNIQUE')) {
      res.status(409).json({ error: `NISN ${nisn} sudah terdaftar.` });
      return;
    }
    res.status(500).json({ error: 'Gagal menyimpan data siswa.' });
  }
});

app.put('/api/students/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const body = req.body || {};
  const existing = db.prepare('SELECT id FROM students WHERE id = ?').get(id);
  if (!existing) {
    res.status(404).json({ error: 'Data siswa tidak ditemukan.' });
    return;
  }

  try {
    db.prepare(`
      UPDATE students SET
        nisn = ?, nipd = ?, nama = ?, jurusan = ?, kelas = ?, tempat_lahir = ?, tanggal_lahir = ?,
        alamat = ?, nama_ayah = ?, nama_ibu = ?, no_telepon = ?, asal_sekolah = ?,
        tahun_masuk = ?, tahun_lulus = ?, status_siswa = ?, foto = ?, dokumen_pendaftaran = ?
      WHERE id = ?
    `).run(
      String(body.nisn || '').trim(),
      String(body.nipd || '').trim(),
      String(body.nama || '').trim(),
      String(body.jurusan || '').trim(),
      String(body.kelas || '').trim(),
      String(body.tempat_lahir || '').trim(),
      String(body.tanggal_lahir || '').trim(),
      String(body.alamat || '').trim(),
      String(body.nama_ayah || '').trim(),
      String(body.nama_ibu || '').trim(),
      String(body.no_telepon || '').trim(),
      String(body.asal_sekolah || '').trim(),
      String(body.tahun_masuk || '').trim(),
      String(body.tahun_lulus || '').trim(),
      String(body.status_siswa || 'AKTIF').trim(),
      String(body.foto || ''),
      serializeDokumen(body.dokumen_pendaftaran),
      id
    );
    const updated = db.prepare('SELECT * FROM students WHERE id = ?').get(id) as Record<string, unknown>;
    res.json(parseStudentRow(updated));
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : '';
    if (msg.includes('UNIQUE')) {
      res.status(409).json({ error: 'NISN sudah digunakan siswa lain.' });
      return;
    }
    res.status(500).json({ error: 'Gagal memperbarui data siswa.' });
  }
});

app.patch('/api/students/:id/documents', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT id FROM students WHERE id = ?').get(id);
  if (!existing) {
    res.status(404).json({ error: 'Data siswa tidak ditemukan.' });
    return;
  }
  const serialized = serializeDokumen(req.body?.dokumen_pendaftaran);
  db.prepare('UPDATE students SET dokumen_pendaftaran = ? WHERE id = ?').run(serialized, id);
  const updated = db.prepare('SELECT * FROM students WHERE id = ?').get(id) as Record<string, unknown>;
  res.json(parseStudentRow(updated));
});

app.delete('/api/students/:id', requireAuth, (req, res) => {
  db.prepare('DELETE FROM students WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

// ---------- PAYMENTS & BILLS ----------

function generateReceiptNo(): string {
  const now = new Date();
  const ym = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
  const countRow = db.prepare("SELECT COUNT(*) as c FROM payments WHERE status = 'LUNAS'").get() as { c: number };
  const seq = String(countRow.c + 1).padStart(4, '0');
  return `KWT/YABOS/${ym}/${seq}`;
}

app.get('/api/payments', requireAuth, (req, res) => {
  const q = String(req.query.q || '').trim();
  const category = String(req.query.category || '').trim();
  const status = String(req.query.status || '').trim();

  const conditions: string[] = [];
  const params: unknown[] = [];

  if (q) {
    conditions.push('(s.nama LIKE ? OR s.nisn LIKE ? OR p.receipt_no LIKE ? OR p.period_label LIKE ?)');
    const like = `%${q}%`;
    params.push(like, like, like, like);
  }
  if (category) {
    conditions.push('p.category = ?');
    params.push(category);
  }
  if (status) {
    conditions.push('p.status = ?');
    params.push(status);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = db.prepare(`
    SELECT p.*, s.nama as student_name, s.nisn as student_nisn, s.nipd as student_nipd, s.kelas as student_kelas, s.jurusan as student_jurusan
    FROM payments p
    JOIN students s ON s.id = p.student_id
    ${whereClause}
    ORDER BY p.id DESC
  `).all(...params);

  res.json(rows);
});

app.post('/api/payments', requireAuth, (req: AuthenticatedRequest, res) => {
  const body = req.body || {};
  const studentId = Number(body.student_id);
  const category = String(body.category || '').trim();
  const periodLabel = String(body.period_label || '').trim();
  const amount = Number(body.amount || 0);
  const markAsPaid = body.status === 'LUNAS' || body.pay_now === true;
  const paymentMethod = String(body.payment_method || (markAsPaid ? 'Tunai' : '-')).trim();
  const notes = String(body.notes || '').trim();

  if (!studentId || !category || amount <= 0) {
    res.status(400).json({ error: 'Siswa, jenis pembayaran, dan nominal wajib valid.' });
    return;
  }

  const student = db.prepare('SELECT id FROM students WHERE id = ?').get(studentId);
  if (!student) {
    res.status(404).json({ error: 'Siswa tidak ditemukan.' });
    return;
  }

  const receiptNo = markAsPaid ? generateReceiptNo() : '';
  const status = markAsPaid ? 'LUNAS' : 'BELUM BAYAR';
  const paidAmount = markAsPaid ? amount : 0;
  const paidAt = markAsPaid ? String(body.paid_at || new Date().toISOString().slice(0, 10)) : '';

  const info = db.prepare(`
    INSERT INTO payments (
      receipt_no, student_id, category, period_label, amount, paid_amount, payment_method, status, paid_at, notes, created_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    receiptNo,
    studentId,
    category,
    periodLabel,
    amount,
    paidAmount,
    paymentMethod,
    status,
    paidAt,
    notes,
    req.authUser?.username || 'Admin'
  );

  const created = db.prepare(`
    SELECT p.*, s.nama as student_name, s.nisn as student_nisn, s.nipd as student_nipd, s.kelas as student_kelas, s.jurusan as student_jurusan
    FROM payments p JOIN students s ON s.id = p.student_id
    WHERE p.id = ?
  `).get(info.lastInsertRowid);

  res.status(201).json(created);
});

app.post('/api/payments/bulk-bill', requireAuth, (req: AuthenticatedRequest, res) => {
  const body = req.body || {};
  const category = String(body.category || '').trim();
  const periodLabel = String(body.period_label || '').trim();
  const amount = Number(body.amount || 0);
  const targetKelas = String(body.kelas || '').trim();
  const targetJurusan = String(body.jurusan || '').trim();
  const notes = String(body.notes || '').trim();

  if (!category || amount <= 0) {
    res.status(400).json({ error: 'Kategori pembayaran dan nominal harus diisi.' });
    return;
  }

  const conditions = ["status_siswa = 'AKTIF'"];
  const params: unknown[] = [];
  if (targetJurusan) {
    conditions.push('jurusan = ?');
    params.push(targetJurusan);
  }
  if (targetKelas) {
    conditions.push('kelas = ?');
    params.push(targetKelas);
  }

  const students = db.prepare(`SELECT id FROM students WHERE ${conditions.join(' AND ')}`).all(...params) as { id: number }[];
  if (students.length === 0) {
    res.status(404).json({ error: 'Tidak ada siswa aktif yang sesuai filter kelas/jurusan.' });
    return;
  }

  const insertStmt = db.prepare(`
    INSERT INTO payments (
      receipt_no, student_id, category, period_label, amount, paid_amount, payment_method, status, paid_at, notes, created_by
    ) VALUES ('', ?, ?, ?, ?, 0, '-', 'BELUM BAYAR', '', ?, ?)
  `);

  const runBulk = db.transaction((list: { id: number }[]) => {
    for (const s of list) {
      insertStmt.run(s.id, category, periodLabel, amount, notes, req.authUser?.username || 'Admin');
    }
  });
  runBulk(students);

  res.status(201).json({ count: students.length });
});

app.post('/api/payments/iuran-batch', requireAuth, (req: AuthenticatedRequest, res) => {
  const body = req.body || {};
  const studentId = Number(body.student_id);
  const rawMonths = Array.isArray(body.months) ? body.months : [];
  const months: string[] = Array.from(
    new Set<string>(rawMonths.map((m: unknown) => String(m || '').trim()).filter(Boolean))
  );
  const monthlyAmount = Number(body.monthly_amount || 250000);
  const payNow = body.pay_now !== false;
  const paymentMethod = String(body.payment_method || (payNow ? 'Tunai' : '-')).trim();
  const paidAt = String(body.paid_at || new Date().toISOString().slice(0, 10)).trim();
  const notes = String(body.notes || '').trim();

  if (!studentId || months.length === 0 || !Number.isFinite(monthlyAmount) || monthlyAmount <= 0) {
    res.status(400).json({ error: 'Siswa, daftar bulan, dan nominal iuran per bulan wajib valid.' });
    return;
  }

  const student = db.prepare('SELECT * FROM students WHERE id = ?').get(studentId) as
    | { id: number; nama: string; nisn: string; nipd: string; kelas: string; jurusan: string }
    | undefined;
  if (!student) {
    res.status(404).json({ error: 'Siswa tidak ditemukan.' });
    return;
  }

  const receiptNo = payNow ? generateReceiptNo() : '';
  const processedMonths: string[] = [];
  let totalNominal = 0;

  const findExistingStmt = db.prepare(`
    SELECT id, status, amount FROM payments
    WHERE student_id = ? AND category = 'Iuran Bulanan' AND LOWER(TRIM(period_label)) = LOWER(TRIM(?))
    ORDER BY id DESC LIMIT 1
  `);

  const updatePaidStmt = db.prepare(`
    UPDATE payments SET
      receipt_no = ?,
      paid_amount = amount,
      payment_method = ?,
      status = 'LUNAS',
      paid_at = ?,
      notes = CASE WHEN ? != '' THEN ? ELSE notes END,
      created_by = ?
    WHERE id = ?
  `);

  const insertStmt = db.prepare(`
    INSERT INTO payments (
      receipt_no, student_id, category, period_label, amount, paid_amount, payment_method, status, paid_at, notes, created_by
    ) VALUES (?, ?, 'Iuran Bulanan', ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const runBatch = db.transaction(() => {
    for (const monthLabel of months) {
      const existing = findExistingStmt.get(studentId, monthLabel) as
        | { id: number; status: string; amount: number }
        | undefined;

      if (payNow) {
        if (existing) {
          if (existing.status === 'LUNAS') continue;
          updatePaidStmt.run(
            receiptNo,
            paymentMethod,
            paidAt,
            notes,
            notes,
            req.authUser?.username || 'Admin',
            existing.id
          );
          processedMonths.push(monthLabel);
          totalNominal += existing.amount;
        } else {
          insertStmt.run(
            receiptNo,
            studentId,
            monthLabel,
            monthlyAmount,
            monthlyAmount,
            paymentMethod,
            'LUNAS',
            paidAt,
            notes || `Pembayaran Iuran Bulanan (${monthLabel})`,
            req.authUser?.username || 'Admin'
          );
          processedMonths.push(monthLabel);
          totalNominal += monthlyAmount;
        }
      } else {
        if (existing) continue;
        insertStmt.run(
          '',
          studentId,
          monthLabel,
          monthlyAmount,
          0,
          '-',
          'BELUM BAYAR',
          '',
          notes || `Tagihan Iuran Bulanan (${monthLabel})`,
          req.authUser?.username || 'Admin'
        );
        processedMonths.push(monthLabel);
        totalNominal += monthlyAmount;
      }
    }
  });

  runBatch();

  if (processedMonths.length === 0) {
    res.status(400).json({
      error: payNow
        ? 'Semua bulan yang dipilih sudah berstatus LUNAS.'
        : 'Semua bulan tersebut sudah memiliki data tagihan/pembayaran.',
    });
    return;
  }

  const receiptPayment = payNow
    ? {
        id: Date.now(),
        receipt_no: receiptNo,
        student_id: student.id,
        category: 'Iuran Bulanan',
        period_label:
          processedMonths.length === 1
            ? processedMonths[0]
            : `${processedMonths.length} Bulan: ${processedMonths.join(', ')}`,
        amount: totalNominal,
        paid_amount: totalNominal,
        payment_method: paymentMethod,
        status: 'LUNAS',
        paid_at: paidAt,
        notes: notes || `Pelunasan Iuran Bulanan (${processedMonths.length} bulan)`,
        created_by: req.authUser?.username || 'Admin',
        created_at: new Date().toISOString(),
        student_name: student.nama,
        student_nisn: student.nisn,
        student_nipd: student.nipd,
        student_kelas: student.kelas,
        student_jurusan: student.jurusan,
      }
    : null;

  res.status(201).json({
    count: processedMonths.length,
    months: processedMonths,
    total_amount: totalNominal,
    receipt_payment: receiptPayment,
  });
});

app.post('/api/payments/:id/pay', requireAuth, (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM payments WHERE id = ?').get(id) as { id: number; amount: number; status: string } | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Data tagihan tidak ditemukan.' });
    return;
  }
  if (existing.status === 'LUNAS') {
    res.status(400).json({ error: 'Tagihan ini sudah lunas.' });
    return;
  }

  const paymentMethod = String(req.body?.payment_method || 'Tunai').trim();
  const paidAt = String(req.body?.paid_at || new Date().toISOString().slice(0, 10));
  const notes = String(req.body?.notes || '').trim();
  const receiptNo = generateReceiptNo();

  db.prepare(`
    UPDATE payments SET
      receipt_no = ?,
      paid_amount = amount,
      payment_method = ?,
      status = 'LUNAS',
      paid_at = ?,
      notes = CASE WHEN ? != '' THEN ? ELSE notes END,
      created_by = ?
    WHERE id = ?
  `).run(receiptNo, paymentMethod, paidAt, notes, notes, req.authUser?.username || 'Admin', id);

  const updated = db.prepare(`
    SELECT p.*, s.nama as student_name, s.nisn as student_nisn, s.nipd as student_nipd, s.kelas as student_kelas, s.jurusan as student_jurusan
    FROM payments p JOIN students s ON s.id = p.student_id
    WHERE p.id = ?
  `).get(id);

  res.json(updated);
});

app.delete('/api/payments/:id', requireAuth, (req, res) => {
  db.prepare('DELETE FROM payments WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

// ---------- TEACHERS ----------

function parseStringList(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw.map((x) => String(x || '').trim()).filter(Boolean);
  }
  const str = String(raw || '').trim();
  if (!str) return [];
  try {
    const parsed = JSON.parse(str);
    if (Array.isArray(parsed)) {
      return parsed.map((x) => String(x || '').trim()).filter(Boolean);
    }
  } catch {
    // fallback for legacy plain text
  }
  return str.split(/\r?\n|;/).map((s) => s.trim()).filter(Boolean);
}

function parseTeacherRow(row: Record<string, unknown>) {
  return {
    ...row,
    jabatan: parseStringList(row.jabatan),
    riwayat_pendidikan: parseStringList(row.riwayat_pendidikan),
    foto: String(row.foto || ''),
  };
}

app.get('/api/teachers', requireAuth, (req, res) => {
  const q = String(req.query.q || '').trim();
  const status = String(req.query.status || '').trim();

  const conditions: string[] = [];
  const params: unknown[] = [];

  if (q) {
    conditions.push('(nama LIKE ? OR niy LIKE ? OR kode_guru LIKE ? OR nik LIKE ? OR bidang_keahlian LIKE ? OR jabatan LIKE ? OR riwayat_pendidikan LIKE ?)');
    const like = `%${q}%`;
    params.push(like, like, like, like, like, like, like);
  }
  if (status) {
    conditions.push('status_guru = ?');
    params.push(status);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = db.prepare(`SELECT * FROM teachers ${whereClause} ORDER BY id DESC`).all(...params) as Record<string, unknown>[];
  res.json(rows.map(parseTeacherRow));
});

app.post('/api/teachers', requireAuth, (req, res) => {
  const body = req.body || {};
  const niy = String(body.niy || '').trim();
  const nama = String(body.nama || '').trim();
  if (!niy || !nama) {
    res.status(400).json({ error: 'NIY dan Nama Guru wajib diisi.' });
    return;
  }

  const jabatanList = parseStringList(body.jabatan);
  const pendidikanList = parseStringList(body.riwayat_pendidikan);

  try {
    const info = db.prepare(`
      INSERT INTO teachers (
        niy, kode_guru, nik, nama, tempat_lahir, tanggal_lahir, jabatan, riwayat_pendidikan, bidang_keahlian, no_telepon, status_guru, foto
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      niy,
      String(body.kode_guru || '').trim(),
      String(body.nik || '').trim(),
      nama,
      String(body.tempat_lahir || '').trim(),
      String(body.tanggal_lahir || '').trim(),
      JSON.stringify(jabatanList),
      JSON.stringify(pendidikanList),
      String(body.bidang_keahlian || '').trim(),
      String(body.no_telepon || '').trim(),
      String(body.status_guru || 'Aktif').trim(),
      String(body.foto || '')
    );
    const created = db.prepare('SELECT * FROM teachers WHERE id = ?').get(info.lastInsertRowid) as Record<string, unknown>;
    res.status(201).json(parseTeacherRow(created));
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : '';
    if (msg.includes('UNIQUE')) {
      res.status(409).json({ error: `NIY ${niy} sudah terdaftar.` });
      return;
    }
    res.status(500).json({ error: 'Gagal menyimpan data guru.' });
  }
});

app.put('/api/teachers/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const body = req.body || {};
  const existing = db.prepare('SELECT id FROM teachers WHERE id = ?').get(id);
  if (!existing) {
    res.status(404).json({ error: 'Data guru tidak ditemukan.' });
    return;
  }
  const jabatanList = parseStringList(body.jabatan);
  const pendidikanList = parseStringList(body.riwayat_pendidikan);

  try {
    db.prepare(`
      UPDATE teachers SET
        niy = ?, kode_guru = ?, nik = ?, nama = ?, tempat_lahir = ?, tanggal_lahir = ?,
        jabatan = ?, riwayat_pendidikan = ?, bidang_keahlian = ?, no_telepon = ?, status_guru = ?, foto = ?
      WHERE id = ?
    `).run(
      String(body.niy || '').trim(),
      String(body.kode_guru || '').trim(),
      String(body.nik || '').trim(),
      String(body.nama || '').trim(),
      String(body.tempat_lahir || '').trim(),
      String(body.tanggal_lahir || '').trim(),
      JSON.stringify(jabatanList),
      JSON.stringify(pendidikanList),
      String(body.bidang_keahlian || '').trim(),
      String(body.no_telepon || '').trim(),
      String(body.status_guru || 'Aktif').trim(),
      String(body.foto || ''),
      id
    );
    const updated = db.prepare('SELECT * FROM teachers WHERE id = ?').get(id) as Record<string, unknown>;
    res.json(parseTeacherRow(updated));
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : '';
    if (msg.includes('UNIQUE')) {
      res.status(409).json({ error: 'NIY sudah digunakan guru lain.' });
      return;
    }
    res.status(500).json({ error: 'Gagal memperbarui data guru.' });
  }
});

app.delete('/api/teachers/:id', requireAuth, (req, res) => {
  db.prepare('DELETE FROM teachers WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

// ---------- LETTERS (SURAT MENYURAT) -> AUTO-LOGS TO MAIL_LOGS KELUAR ----------

function nextAgendaNo(type: 'MASUK' | 'KELUAR'): string {
  const prefix = type === 'MASUK' ? 'SM' : 'SK';
  const year = new Date().getFullYear();
  const countRow = db.prepare('SELECT COUNT(*) as c FROM mail_logs WHERE type = ?').get(type) as { c: number };
  return `${prefix}-${year}/${String(countRow.c + 1).padStart(3, '0')}`;
}

function parseJsonArray(raw: unknown): unknown[] {
  if (Array.isArray(raw)) return raw;
  try {
    const parsed = JSON.parse(String(raw || '[]'));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function parseLetterRow(row: Record<string, unknown>) {
  return {
    ...row,
    tempat_surat: String(row.tempat_surat || 'Sri Agung'),
    signers: parseJsonArray(row.signers),
  };
}

function parseTemplateRow(row: Record<string, unknown>) {
  return {
    ...row,
    default_tempat: String(row.default_tempat || 'Sri Agung'),
    default_signers: parseJsonArray(row.default_signers),
  };
}

app.get('/api/letters', requireAuth, (req, res) => {
  const q = String(req.query.q || '').trim();
  const rows = (q
    ? db
        .prepare(
          'SELECT * FROM letters WHERE nomor_surat LIKE ? OR perihal LIKE ? OR tujuan LIKE ? OR jenis_surat LIKE ? ORDER BY id DESC'
        )
        .all(`%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`)
    : db.prepare('SELECT * FROM letters ORDER BY id DESC').all()) as Record<string, unknown>[];
  res.json(rows.map(parseLetterRow));
});

app.post('/api/letters', requireAuth, (req: AuthenticatedRequest, res) => {
  const body = req.body || {};
  const nomor_surat = String(body.nomor_surat || '').trim();
  const jenis_surat = String(body.jenis_surat || '').trim();
  const perihal = String(body.perihal || '').trim();
  const tujuan = String(body.tujuan || '').trim();
  const tempat_surat = String(body.tempat_surat || 'Sri Agung').trim() || 'Sri Agung';
  const tanggal_surat = String(body.tanggal_surat || new Date().toISOString().slice(0, 10)).trim();
  const lampiran = String(body.lampiran || '-').trim();
  const isi_surat = String(body.isi_surat || '').trim();
  const penandatangan = String(body.penandatangan || '').trim();
  const jabatan_penandatangan = String(body.jabatan_penandatangan || 'Kepala SMK YABOS').trim();
  const niy_penandatangan = String(body.niy_penandatangan || '').trim();
  const signersJson = JSON.stringify(parseJsonArray(body.signers));

  if (!nomor_surat || !perihal || !tujuan || !isi_surat) {
    res.status(400).json({ error: 'Nomor surat, perihal, tujuan, dan isi surat wajib diisi.' });
    return;
  }

  try {
    const createTx = db.transaction(() => {
      const info = db.prepare(`
        INSERT INTO letters (
          nomor_surat, jenis_surat, perihal, tujuan, tempat_surat, tanggal_surat, lampiran, isi_surat,
          penandatangan, jabatan_penandatangan, niy_penandatangan, signers, status, created_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Terkirim', ?)
      `).run(
        nomor_surat,
        jenis_surat || 'Surat Resmi',
        perihal,
        tujuan,
        tempat_surat,
        tanggal_surat,
        lampiran,
        isi_surat,
        penandatangan,
        jabatan_penandatangan,
        niy_penandatangan,
        signersJson,
        req.authUser?.username || 'Admin'
      );

      const letterId = Number(info.lastInsertRowid);
      const agendaNo = nextAgendaNo('KELUAR');

      // Automatically record outgoing letter in mail_logs!
      db.prepare(`
        INSERT INTO mail_logs (
          type, no_agenda, nomor_surat, tanggal_surat, tanggal_catat,
          pengirim_atau_tujuan, perihal, sifat, keterangan, source_letter_id, lampiran_file
        ) VALUES ('KELUAR', ?, ?, ?, ?, ?, ?, 'Penting', ?, ?, '')
      `).run(
        agendaNo,
        nomor_surat,
        tanggal_surat,
        new Date().toISOString().slice(0, 10),
        tujuan,
        perihal,
        `Tercatat otomatis dari Surat Menyurat (${jenis_surat || 'Surat Resmi'})`,
        letterId
      );

      return db.prepare('SELECT * FROM letters WHERE id = ?').get(letterId) as Record<string, unknown>;
    });

    const created = createTx();
    res.status(201).json(parseLetterRow(created));
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : '';
    if (msg.includes('UNIQUE')) {
      res.status(409).json({ error: `Nomor surat ${nomor_surat} sudah pernah dibuat.` });
      return;
    }
    res.status(500).json({ error: 'Gagal menyimpan surat keluar.' });
  }
});

app.delete('/api/letters/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const delTx = db.transaction(() => {
    db.prepare('DELETE FROM mail_logs WHERE source_letter_id = ?').run(id);
    db.prepare('DELETE FROM letters WHERE id = ?').run(id);
  });
  delTx();
  res.json({ ok: true });
});

// ---------- LETTER TEMPLATES (KONSEP / JENIS SURAT) ----------

app.get('/api/letter-templates', requireAuth, (_req, res) => {
  const rows = db.prepare('SELECT * FROM letter_templates ORDER BY id ASC').all() as Record<string, unknown>[];
  res.json(rows.map(parseTemplateRow));
});

app.post('/api/letter-templates', requireAuth, (req, res) => {
  const b = req.body || {};
  const name = String(b.name || '').trim();
  const default_perihal = String(b.default_perihal || '').trim();
  const default_tujuan = String(b.default_tujuan || '').trim();
  const default_tempat = String(b.default_tempat || 'Sri Agung').trim() || 'Sri Agung';
  const default_lampiran = String(b.default_lampiran || '-').trim() || '-';
  const default_isi = String(b.default_isi || '').trim();
  const default_signers = JSON.stringify(parseJsonArray(b.default_signers));

  if (!name || !default_isi) {
    res.status(400).json({ error: 'Nama jenis/konsep surat dan isi konsep surat wajib diisi.' });
    return;
  }

  try {
    const info = db.prepare(`
      INSERT INTO letter_templates (name, default_perihal, default_tujuan, default_tempat, default_lampiran, default_isi, default_signers)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(name, default_perihal, default_tujuan, default_tempat, default_lampiran, default_isi, default_signers);
    const created = db.prepare('SELECT * FROM letter_templates WHERE id = ?').get(info.lastInsertRowid) as Record<string, unknown>;
    res.status(201).json(parseTemplateRow(created));
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : '';
    if (msg.includes('UNIQUE')) {
      res.status(409).json({ error: `Konsep jenis surat "${name}" sudah ada.` });
      return;
    }
    res.status(500).json({ error: 'Gagal menyimpan konsep surat.' });
  }
});

app.delete('/api/letter-templates/:id', requireAuth, (req, res) => {
  db.prepare('DELETE FROM letter_templates WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

// ---------- MAIL LOGS (SURAT MASUK & KELUAR) ----------

app.get('/api/mail-logs', requireAuth, (req, res) => {
  const type = String(req.query.type || '').trim();
  const q = String(req.query.q || '').trim();

  const conditions: string[] = [];
  const params: unknown[] = [];

  if (type === 'MASUK' || type === 'KELUAR') {
    conditions.push('type = ?');
    params.push(type);
  }
  if (q) {
    conditions.push('(nomor_surat LIKE ? OR no_agenda LIKE ? OR pengirim_atau_tujuan LIKE ? OR perihal LIKE ?)');
    const like = `%${q}%`;
    params.push(like, like, like, like);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = db.prepare(`SELECT * FROM mail_logs ${whereClause} ORDER BY id DESC`).all(...params);
  res.json(rows);
});

app.post('/api/mail-logs', requireAuth, (req, res) => {
  const body = req.body || {};
  const type = body.type === 'KELUAR' ? 'KELUAR' : 'MASUK';
  const nomor_surat = String(body.nomor_surat || '').trim();
  const tanggal_surat = String(body.tanggal_surat || '').trim();
  const tanggal_catat = String(body.tanggal_catat || new Date().toISOString().slice(0, 10)).trim();
  const pengirim_atau_tujuan = String(body.pengirim_atau_tujuan || '').trim();
  const perihal = String(body.perihal || '').trim();
  const sifat = ['Biasa', 'Penting', 'Segera'].includes(body.sifat) ? body.sifat : 'Biasa';
  const keterangan = String(body.keterangan || '').trim();
  const lampiran_file = String(body.lampiran_file || '');
  const no_agenda = String(body.no_agenda || '').trim() || nextAgendaNo(type);

  if (!nomor_surat || !pengirim_atau_tujuan || !perihal) {
    res.status(400).json({ error: 'Nomor surat, pengirim/tujuan, dan perihal wajib diisi.' });
    return;
  }

  const info = db.prepare(`
    INSERT INTO mail_logs (
      type, no_agenda, nomor_surat, tanggal_surat, tanggal_catat,
      pengirim_atau_tujuan, perihal, sifat, keterangan, source_letter_id, lampiran_file
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)
  `).run(
    type,
    no_agenda,
    nomor_surat,
    tanggal_surat || tanggal_catat,
    tanggal_catat,
    pengirim_atau_tujuan,
    perihal,
    sifat,
    keterangan,
    lampiran_file
  );

  res.status(201).json(db.prepare('SELECT * FROM mail_logs WHERE id = ?').get(info.lastInsertRowid));
});

app.delete('/api/mail-logs/:id', requireAuth, (req, res) => {
  db.prepare('DELETE FROM mail_logs WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

// ---------- SCHOOL SETTINGS & KOP SURAT ----------

function parseSchoolSettingsRow(row: Record<string, unknown>) {
  return {
    ...row,
    treasurer_niy: String(row.treasurer_niy || ''),
    headmaster_signature_url: String(row.headmaster_signature_url || ''),
    treasurer_signature_url: String(row.treasurer_signature_url || ''),
    stamp_url: String(row.stamp_url || ''),
    extra_signers: parseJsonArray(row.extra_signers),
  };
}

app.get('/api/school-settings', (_req, res) => {
  const settings = db.prepare('SELECT * FROM school_settings WHERE id = 1').get() as Record<string, unknown>;
  res.json(parseSchoolSettingsRow(settings));
});

app.put('/api/school-settings', requireAuth, (req, res) => {
  const b = req.body || {};
  const extraSignersJson = JSON.stringify(parseJsonArray(b.extra_signers));
  db.prepare(`
    UPDATE school_settings SET
      yayasan_name = ?,
      school_name = ?,
      address = ?,
      email = ?,
      npsn = ?,
      website = ?,
      phone = ?,
      headmaster_name = ?,
      headmaster_niy = ?,
      treasurer_name = ?,
      treasurer_niy = ?,
      logo_url = ?,
      headmaster_signature_url = ?,
      treasurer_signature_url = ?,
      stamp_url = ?,
      extra_signers = ?,
      updated_at = datetime('now')
    WHERE id = 1
  `).run(
    String(b.yayasan_name || '').trim(),
    String(b.school_name || '').trim(),
    String(b.address || '').trim(),
    String(b.email || '').trim(),
    String(b.npsn || '').trim(),
    String(b.website || '').trim(),
    String(b.phone || '').trim(),
    String(b.headmaster_name || '').trim(),
    String(b.headmaster_niy || '').trim(),
    String(b.treasurer_name || '').trim(),
    String(b.treasurer_niy || '').trim(),
    String(b.logo_url || '/assets/aistudio/Logo_bf6150a9.png'),
    String(b.headmaster_signature_url || ''),
    String(b.treasurer_signature_url || ''),
    String(b.stamp_url || ''),
    extraSignersJson
  );
  const updated = db.prepare('SELECT * FROM school_settings WHERE id = 1').get() as Record<string, unknown>;
  res.json(parseSchoolSettingsRow(updated));
});

// ---------- ACCOUNT MANAGEMENT ----------

app.get('/api/users', requireAuth, (req: AuthenticatedRequest, res) => {
  if (req.authUser?.role !== 'Administrator') {
    res.status(403).json({ error: 'Menu manajemen akun hanya dapat diakses oleh Administrator.' });
    return;
  }
  const users = db.prepare(
    'SELECT id, username, full_name, role, status, photo, created_at FROM users ORDER BY id ASC'
  ).all();
  res.json(users);
});

app.post('/api/users', requireAuth, (req: AuthenticatedRequest, res) => {
  if (req.authUser?.role !== 'Administrator') {
    res.status(403).json({ error: 'Hanya Administrator yang dapat menambah akun.' });
    return;
  }

  const username = String(req.body?.username || '').trim();
  const password = String(req.body?.password || '');
  const full_name = String(req.body?.full_name || '').trim();
  const role = String(req.body?.role || 'Tata Usaha').trim();
  const status = req.body?.status === 'Nonaktif' ? 'Nonaktif' : 'Aktif';
  const photo = String(req.body?.photo || '');

  if (username.length < 3 || !full_name || password.length < 6) {
    res.status(400).json({ error: 'ID Pengguna minimal 3 karakter, Nama wajib diisi, dan Kata Sandi minimal 6 karakter.' });
    return;
  }

  try {
    const info = db.prepare(`
      INSERT INTO users (username, password_hash, full_name, role, status, photo)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(username, hashPassword(password), full_name, role, status, photo);
    res.status(201).json(
      db.prepare('SELECT id, username, full_name, role, status, photo, created_at FROM users WHERE id = ?').get(info.lastInsertRowid)
    );
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : '';
    if (msg.includes('UNIQUE')) {
      res.status(409).json({ error: `ID Pengguna "${username}" sudah digunakan.` });
      return;
    }
    res.status(500).json({ error: 'Gagal menambahkan akun.' });
  }
});

app.put('/api/users/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const isSelf = req.authUser?.userId === id;
  if (req.authUser?.role !== 'Administrator' && !isSelf) {
    res.status(403).json({ error: 'Akses ditolak.' });
    return;
  }

  const existing = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as
    | { id: number; username: string; role: string; status: string }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Akun tidak ditemukan.' });
    return;
  }

  const full_name = String(req.body?.full_name || '').trim();
  const role = req.authUser?.role === 'Administrator' ? String(req.body?.role || existing.role).trim() : existing.role;
  const status = req.authUser?.role === 'Administrator' ? (req.body?.status === 'Nonaktif' ? 'Nonaktif' : 'Aktif') : existing.status;
  const photo = req.body?.photo !== undefined ? String(req.body.photo) : undefined;
  const newPassword = String(req.body?.password || '');

  if (!full_name) {
    res.status(400).json({ error: 'Nama lengkap wajib diisi.' });
    return;
  }

  if (newPassword && newPassword.length < 6) {
    res.status(400).json({ error: 'Kata sandi baru minimal 6 karakter.' });
    return;
  }

  if (newPassword) {
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(newPassword), id);
  }

  if (photo !== undefined) {
    db.prepare('UPDATE users SET full_name = ?, role = ?, status = ?, photo = ? WHERE id = ?').run(full_name, role, status, photo, id);
  } else {
    db.prepare('UPDATE users SET full_name = ?, role = ?, status = ? WHERE id = ?').run(full_name, role, status, id);
  }

  res.json(db.prepare('SELECT id, username, full_name, role, status, photo, created_at FROM users WHERE id = ?').get(id));
});

app.delete('/api/users/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  if (req.authUser?.role !== 'Administrator') {
    res.status(403).json({ error: 'Hanya Administrator yang dapat menghapus akun.' });
    return;
  }
  const id = Number(req.params.id);
  if (id === req.authUser.userId) {
    res.status(400).json({ error: 'Tidak dapat menghapus akun yang sedang aktif digunakan.' });
    return;
  }
  db.prepare('DELETE FROM users WHERE id = ?').run(id);
  res.json({ ok: true });
});

app.get('/api/export/gas-files', requireAuth, (req: AuthenticatedRequest, res) => {
  if (req.authUser?.role !== 'Administrator') {
    res.status(403).json({ error: 'Hanya Administrator yang dapat mengunduh paket Apps Script.' });
    return;
  }
  const gasDir = path.resolve(process.cwd(), 'apps-script');
  const readSafe = (file: string) => {
    const p = path.join(gasDir, file);
    return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : '';
  };
  const codeGs = readSafe('Code.gs');
  const indexHtml = readSafe('index.html');
  const manifest = readSafe('appsscript.json');
  const guide = readSafe('PANDUAN_DEPLOY.md');
  if (!codeGs || !indexHtml) {
    res.status(404).json({ error: 'Paket Apps Script belum dibuild.' });
    return;
  }
  res.json({
    files: [
      { name: 'Code.gs', content: codeGs },
      { name: 'index.html', content: indexHtml },
      { name: 'appsscript.json', content: manifest },
      { name: 'PANDUAN_DEPLOY.md', content: guide },
    ],
  });
});

// ---------- SERVER STARTUP (VITE IN DEV, DIST IN PROD) ----------

const NO_WS_VITE_CLIENT_JS = `
const sheetsMap = new Map();
const linkSheetsMap = new Map();
if ("document" in globalThis) {
  document.querySelectorAll("style[data-vite-dev-id]").forEach((el) => {
    sheetsMap.set(el.getAttribute("data-vite-dev-id"), el);
  });
  document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id]').forEach((el) => {
    linkSheetsMap.set(el.getAttribute("data-vite-dev-id"), el);
  });
}
let lastInsertedStyle;
export function updateStyle(id, content) {
  if (linkSheetsMap.has(id)) return;
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement("style");
    style.setAttribute("type", "text/css");
    style.setAttribute("data-vite-dev-id", id);
    style.textContent = content;
    if (!lastInsertedStyle) {
      document.head.appendChild(style);
      setTimeout(() => { lastInsertedStyle = undefined; }, 0);
    } else {
      lastInsertedStyle.insertAdjacentElement("afterend", style);
    }
    lastInsertedStyle = style;
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}
export function removeStyle(id) {
  if (linkSheetsMap.has(id)) {
    document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id="' + CSS.escape(id) + '"]').forEach((el) => el.remove());
    linkSheetsMap.delete(id);
  }
  const style = sheetsMap.get(id);
  if (style) {
    style.remove();
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  const data = {};
  return {
    get data() { return data; },
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url, queryToInject) {
  if (!url || (url[0] !== "." && url[0] !== "/")) return url;
  const pathname = url.replace(/[?#].*$/, "");
  const { search, hash } = new URL(url, "http://vite.dev");
  return pathname + "?" + queryToInject + (search ? "&" + search.slice(1) : "") + (hash || "");
}
export class ErrorOverlay {}
`;

async function startServer() {
  const PORT = 3000;
  if (process.env.NODE_ENV !== 'production') {
    app.get('/@vite/client', (_req, res) => {
      res.type('application/javascript; charset=utf-8').send(NO_WS_VITE_CLIENT_JS);
    });
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SMK YABOS Admin server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
