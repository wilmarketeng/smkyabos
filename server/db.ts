import Database from 'better-sqlite3';
import path from 'path';

const dbPath = path.resolve(process.cwd(), 'smk_yabos.db');
const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      full_name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'Tata Usaha',
      status TEXT NOT NULL DEFAULT 'Aktif',
      photo TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS school_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      yayasan_name TEXT NOT NULL,
      school_name TEXT NOT NULL,
      address TEXT NOT NULL,
      email TEXT NOT NULL,
      npsn TEXT NOT NULL,
      website TEXT NOT NULL,
      phone TEXT NOT NULL,
      headmaster_name TEXT NOT NULL,
      headmaster_niy TEXT NOT NULL,
      treasurer_name TEXT NOT NULL,
      treasurer_niy TEXT NOT NULL DEFAULT '',
      logo_url TEXT NOT NULL,
      headmaster_signature_url TEXT NOT NULL DEFAULT '',
      treasurer_signature_url TEXT NOT NULL DEFAULT '',
      stamp_url TEXT NOT NULL DEFAULT '',
      extra_signers TEXT NOT NULL DEFAULT '[]',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS students (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nisn TEXT NOT NULL UNIQUE,
      nipd TEXT NOT NULL DEFAULT '',
      nama TEXT NOT NULL,
      jurusan TEXT NOT NULL,
      kelas TEXT NOT NULL,
      tempat_lahir TEXT NOT NULL DEFAULT '',
      tanggal_lahir TEXT NOT NULL DEFAULT '',
      alamat TEXT NOT NULL DEFAULT '',
      nama_ayah TEXT NOT NULL DEFAULT '',
      nama_ibu TEXT NOT NULL DEFAULT '',
      no_telepon TEXT NOT NULL DEFAULT '',
      asal_sekolah TEXT NOT NULL DEFAULT '',
      tahun_masuk TEXT NOT NULL DEFAULT '',
      tahun_lulus TEXT NOT NULL DEFAULT '',
      status_siswa TEXT NOT NULL DEFAULT 'AKTIF',
      foto TEXT NOT NULL DEFAULT '',
      dokumen_pendaftaran TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      receipt_no TEXT NOT NULL DEFAULT '',
      student_id INTEGER NOT NULL,
      category TEXT NOT NULL,
      period_label TEXT NOT NULL DEFAULT '',
      amount INTEGER NOT NULL,
      paid_amount INTEGER NOT NULL DEFAULT 0,
      payment_method TEXT NOT NULL DEFAULT 'Tunai',
      status TEXT NOT NULL DEFAULT 'BELUM BAYAR',
      paid_at TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      created_by TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS teachers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      niy TEXT NOT NULL UNIQUE,
      kode_guru TEXT NOT NULL DEFAULT '',
      nik TEXT NOT NULL DEFAULT '',
      nama TEXT NOT NULL,
      tempat_lahir TEXT NOT NULL DEFAULT '',
      tanggal_lahir TEXT NOT NULL DEFAULT '',
      jabatan TEXT NOT NULL DEFAULT '[]',
      riwayat_pendidikan TEXT NOT NULL DEFAULT '[]',
      bidang_keahlian TEXT NOT NULL DEFAULT '',
      no_telepon TEXT NOT NULL DEFAULT '',
      status_guru TEXT NOT NULL DEFAULT 'Aktif',
      foto TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS letters (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nomor_surat TEXT NOT NULL UNIQUE,
      jenis_surat TEXT NOT NULL,
      perihal TEXT NOT NULL,
      tujuan TEXT NOT NULL,
      tempat_surat TEXT NOT NULL DEFAULT 'Sri Agung',
      tanggal_surat TEXT NOT NULL,
      lampiran TEXT NOT NULL DEFAULT '-',
      isi_surat TEXT NOT NULL,
      penandatangan TEXT NOT NULL,
      jabatan_penandatangan TEXT NOT NULL DEFAULT 'Kepala SMK YABOS',
      niy_penandatangan TEXT NOT NULL DEFAULT '',
      signers TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL DEFAULT 'Terkirim',
      created_by TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS mail_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT NOT NULL CHECK (type IN ('MASUK', 'KELUAR')),
      no_agenda TEXT NOT NULL,
      nomor_surat TEXT NOT NULL,
      tanggal_surat TEXT NOT NULL,
      tanggal_catat TEXT NOT NULL,
      pengirim_atau_tujuan TEXT NOT NULL,
      perihal TEXT NOT NULL,
      sifat TEXT NOT NULL DEFAULT 'Biasa',
      keterangan TEXT NOT NULL DEFAULT '',
      source_letter_id INTEGER DEFAULT NULL,
      lampiran_file TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (source_letter_id) REFERENCES letters(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS reminders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      date_str TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'Administrasi',
      is_done INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS letter_templates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      default_perihal TEXT NOT NULL DEFAULT '',
      default_tujuan TEXT NOT NULL DEFAULT '',
      default_tempat TEXT NOT NULL DEFAULT 'Sri Agung',
      default_lampiran TEXT NOT NULL DEFAULT '-',
      default_isi TEXT NOT NULL,
      default_signers TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  // Safe migrations for pre-existing database files
  const studentCols = db.prepare("PRAGMA table_info('students')").all() as { name: string }[];
  if (!studentCols.some((c) => c.name === 'dokumen_pendaftaran')) {
    db.exec("ALTER TABLE students ADD COLUMN dokumen_pendaftaran TEXT NOT NULL DEFAULT '{}'");
  }
  const teacherCols = db.prepare("PRAGMA table_info('teachers')").all() as { name: string }[];
  if (!teacherCols.some((c) => c.name === 'jabatan')) {
    db.exec("ALTER TABLE teachers ADD COLUMN jabatan TEXT NOT NULL DEFAULT '[]'");
  }
  if (!teacherCols.some((c) => c.name === 'foto')) {
    db.exec("ALTER TABLE teachers ADD COLUMN foto TEXT NOT NULL DEFAULT ''");
  }
  const settingsCols = db.prepare("PRAGMA table_info('school_settings')").all() as { name: string }[];
  if (!settingsCols.some((c) => c.name === 'headmaster_signature_url')) {
    db.exec("ALTER TABLE school_settings ADD COLUMN headmaster_signature_url TEXT NOT NULL DEFAULT ''");
  }
  if (!settingsCols.some((c) => c.name === 'treasurer_niy')) {
    db.exec("ALTER TABLE school_settings ADD COLUMN treasurer_niy TEXT NOT NULL DEFAULT ''");
  }
  if (!settingsCols.some((c) => c.name === 'treasurer_signature_url')) {
    db.exec("ALTER TABLE school_settings ADD COLUMN treasurer_signature_url TEXT NOT NULL DEFAULT ''");
  }
  if (!settingsCols.some((c) => c.name === 'stamp_url')) {
    db.exec("ALTER TABLE school_settings ADD COLUMN stamp_url TEXT NOT NULL DEFAULT ''");
  }
  if (!settingsCols.some((c) => c.name === 'extra_signers')) {
    db.exec("ALTER TABLE school_settings ADD COLUMN extra_signers TEXT NOT NULL DEFAULT '[]'");
  }
  const letterCols = db.prepare("PRAGMA table_info('letters')").all() as { name: string }[];
  if (!letterCols.some((c) => c.name === 'tempat_surat')) {
    db.exec("ALTER TABLE letters ADD COLUMN tempat_surat TEXT NOT NULL DEFAULT 'Sri Agung'");
  }
  if (!letterCols.some((c) => c.name === 'signers')) {
    db.exec("ALTER TABLE letters ADD COLUMN signers TEXT NOT NULL DEFAULT '[]'");
  }
  const tplCols = db.prepare("PRAGMA table_info('letter_templates')").all() as { name: string }[];
  if (!tplCols.some((c) => c.name === 'default_tempat')) {
    db.exec("ALTER TABLE letter_templates ADD COLUMN default_tempat TEXT NOT NULL DEFAULT 'Sri Agung'");
  }
  if (!tplCols.some((c) => c.name === 'default_signers')) {
    db.exec("ALTER TABLE letter_templates ADD COLUMN default_signers TEXT NOT NULL DEFAULT '[]'");
  }

  // Seed default letter templates when table is empty
  const tplCount = db.prepare('SELECT COUNT(*) as count FROM letter_templates').get() as { count: number };
  if (tplCount.count === 0) {
    const insertTpl = db.prepare(`
      INSERT INTO letter_templates (name, default_perihal, default_tujuan, default_tempat, default_lampiran, default_isi, default_signers)
      VALUES (?, ?, ?, 'Sri Agung', ?, ?, '[]')
    `);
    insertTpl.run(
      'Surat Keterangan Aktif Siswa',
      'Surat Keterangan Siswa Aktif',
      'Orang Tua / Wali Siswa & Instansi Terkait',
      '-',
      `Yang bertanda tangan di bawah ini Kepala SMK YABOS Yayasan Al-Farizi Boarding School menerangkan bahwa:\n\nNama Siswa : [Nama Lengkap Siswa]\nNISN       : [NISN]\nKelas      : [Kelas / Jurusan]\n\nAdalah benar peserta didik aktif SMK YABOS pada Tahun Pelajaran 2026/2027 dan berkelakuan baik selama menempuh pendidikan.\n\nDemikian surat keterangan ini dibuat dengan sebenarnya untuk dapat dipergunakan sebagaimana mestinya.`
    );
    insertTpl.run(
      'Surat Pengantar PKL',
      'Permohonan Penempatan Praktek Kerja Lapangan (PKL)',
      'Pimpinan Dunia Usaha / Dunia Industri (DU/DI)',
      '1 Berkas Daftar Nama Siswa',
      `Dengan hormat,\n\nSehubungan dengan pelaksanaan program kurikulum sekolah kejuruan di SMK YABOS, bersama ini kami mengajukan permohonan penempatan Praktek Kerja Lapangan (PKL) bagi siswa kami kompetensi keahlian ATPH / TSM.\n\nAdapun pelaksanaan PKL direncanakan berlangsung selama 3 (tiga) bulan. Besar harapan kami Bapak/Ibu berkenan menerima dan membimbing siswa kami.\n\nAtas perhatian dan kerja sama yang baik, kami ucapkan terima kasih.`
    );
    insertTpl.run(
      'Surat Panggilan Orang Tua',
      'Undangan Pertemuan Orang Tua / Wali Siswa',
      'Bapak/Ibu Orang Tua / Wali Siswa',
      '-',
      `Assalamu'alaikum Wr. Wb.\n\nDengan hormat, kami mengharapkan kehadiran Bapak/Ibu Orang Tua / Wali Siswa SMK YABOS pada:\n\nHari / Tanggal : [Hari, Tanggal]\nWaktu          : 09.00 WIB s.d. Selesai\nTempat         : Ruang Pertemuan SMK YABOS\nKeperluan      : Pembahasan Perkembangan Akademik & Administrasi Siswa\n\nMengingat pentingnya hal tersebut, kami mohon kehadiran Bapak/Ibu tepat pada waktunya. Wassalamu'alaikum Wr. Wb.`
    );
    insertTpl.run(
      'Surat Tugas Guru',
      'Surat Tugas Pendidik / Tenaga Kependidikan',
      'Yang Bersangkutan / Instansi Tujuan',
      '-',
      `Kepala SMK YABOS Yayasan Al-Farizi Boarding School menugaskan kepada:\n\nNama     : [Nama Guru]\nNIY      : [NIY]\nJabatan  : Guru Mata Pelajaran\n\nUntuk melaksanakan tugas kedinasan / pendampingan kegiatan sekolah sesuai jadwal yang telah ditetapkan.\n\nDemikian surat tugas ini diterbitkan untuk dilaksanakan dengan penuh tanggung jawab.`
    );
    insertTpl.run(
      'Surat Keluar Umum',
      'Pemberitahuan Resmi Sekolah',
      'Pihak Terkait',
      '-',
      `Dengan hormat,\n\nMelalui surat ini kami sampaikan informasi resmi dari SMK YABOS Yayasan Al-Farizi Boarding School terkait pelaksanaan kegiatan sekolah.\n\nDemikian surat ini disampaikan, atas perhatian dan kerja samanya kami ucapkan terima kasih.`
    );
  }

  // Seed default Kop Surat matching user's uploaded kop_surat_b579142d.jpeg & Logo_bf6150a9.png
  const settingsCount = db.prepare('SELECT COUNT(*) as count FROM school_settings').get() as { count: number };
  if (settingsCount.count === 0) {
    db.prepare(`
      INSERT INTO school_settings (
        id, yayasan_name, school_name, address, email, npsn, website, phone,
        headmaster_name, headmaster_niy, treasurer_name, treasurer_niy, logo_url
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      1,
      'YAYASAN AL-FARIZI BOARDING SCHOOL (YABOS)',
      'SMK YABOS',
      'Jl. Srikandi RT. 002 RW. 003 Desa Sri Agung Primer 3 Kec. Karang Agung Ilir Kab. Banyuasin Sumatera Selatan 30971',
      'smkyaboskai@gmail.com',
      '70005494',
      'http://smkyaboskai.sch.id/',
      '0812-7340-8890',
      'H. Ahmad Alfarizi, S.Pd., M.Pd.',
      '198405122010011004',
      'Siti Rahmawati, S.E.',
      '199411022019032007',
      '/assets/aistudio/Logo_bf6150a9.png'
    );
  }

  // Seed sample school records only when students table is empty
  const studentCount = db.prepare('SELECT COUNT(*) as count FROM students').get() as { count: number };
  if (studentCount.count === 0) {
    const insertStudent = db.prepare(`
      INSERT INTO students (
        nisn, nipd, nama, jurusan, kelas, tempat_lahir, tanggal_lahir,
        alamat, nama_ayah, nama_ibu, no_telepon, asal_sekolah, tahun_masuk, tahun_lulus, status_siswa, foto, dokumen_pendaftaran
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const docFull = JSON.stringify({
      ijazah_smp: true,
      kartu_keluarga: true,
      ktp_ortu: true,
      akta_kelahiran: true,
      formulir: true,
    });
    const docPartial = JSON.stringify({
      ijazah_smp: true,
      kartu_keluarga: true,
      ktp_ortu: false,
      akta_kelahiran: true,
      formulir: true,
    });

    const s1 = insertStudent.run(
      '0084512901', '2425001', 'Ahmad Fauzan Pratama',
      'Agribisnis Tanaman Pangan dan Hortikultura (ATPH)', 'XII ATPH',
      'Banyuasin', '2008-04-14', 'Desa Sri Agung Primer 3 Kec. Karang Agung Ilir',
      'Hendra Wijaya', 'Nurhayati', '085267112340', 'SMPN 1 Karang Agung Ilir', '2024', '', 'AKTIF', '', docFull
    ).lastInsertRowid;

    const s2 = insertStudent.run(
      '0093124578', '2526012', 'Rizky Maulana Saputra',
      'Teknik Sepeda Motor (TSM)', 'XI TSM',
      'Palembang', '2009-08-22', 'Desa Sumber Rejeki Primer 5 Kec. Karang Agung Ilir',
      'Supriyadi', 'Sri Wahyuni', '081377889012', 'MTs Al-Farizi Banyuasin', '2025', '', 'AKTIF', '', docPartial
    ).lastInsertRowid;

    const s3 = insertStudent.run(
      '0102938475', '2627003', 'Nadia Putri Lestari',
      'Agribisnis Tanaman Pangan dan Hortikultura (ATPH)', 'X ATPH',
      'Banyuasin', '2010-02-11', 'Jl. Srikandi RT 004 Desa Sri Agung',
      'Budi Santoso', 'Aminah', '082188993344', 'SMPN 2 Karang Agung Ilir', '2026', '', 'AKTIF', '', docPartial
    ).lastInsertRowid;

    const s4 = insertStudent.run(
      '0097781234', '2526019', 'Dimas Aditya Putra',
      'Teknik Sepeda Motor (TSM)', 'XII TSM',
      'Musi Banyuasin', '2008-11-05', 'Desa Maju Jaya Primer 2 Kec. Karang Agung Ilir',
      'Slamet Riyadi', 'Kartini', '085344556677', 'SMPN 1 Karang Agung Ilir', '2024', '', 'AKTIF', '', docFull
    ).lastInsertRowid;

    const s5 = insertStudent.run(
      '0071122334', '2324008', 'Siti Aisyah',
      'Agribisnis Tanaman Pangan dan Hortikultura (ATPH)', 'XII ATPH',
      'Banyuasin', '2007-06-19', 'Desa Tabala Jaya Kec. Karang Agung Ilir',
      'M. Yusuf', 'Halimah', '081299887711', 'MTs Darussalam', '2023', '2026', 'LULUS/ALUMNI', '', docFull
    ).lastInsertRowid;

    const insertPayment = db.prepare(`
      INSERT INTO payments (
        receipt_no, student_id, category, period_label, amount, paid_amount, payment_method, status, paid_at, notes, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertPayment.run('KWT/YABOS/202611/0001', s1, 'Iuran Bulanan', 'November 2026', 250000, 250000, 'Tunai', 'LUNAS', '2026-11-10', 'Pembayaran SPP tepat waktu', 'Sistem');
    insertPayment.run('', s1, 'Ujian Kompetensi Keahlian (UKK)', 'Tahun Ajaran 2026/2027', 450000, 0, '-', 'BELUM BAYAR', '', 'Tagihan UKK Kelas XII ATPH', 'Sistem');
    insertPayment.run('', s1, 'Iuran Bulanan', 'Desember 2026', 250000, 0, '-', 'BELUM BAYAR', '', 'SPP Bulan Desember 2026', 'Sistem');

    insertPayment.run('KWT/YABOS/202611/0002', s2, 'Praktek Kerja Lapangan (PKL)', 'Gelombang 1 2026', 600000, 600000, 'Transfer Bank', 'LUNAS', '2026-11-15', 'Lunas biaya pembekalan & monitoring PKL', 'Sistem');
    insertPayment.run('', s2, 'Iuran Bulanan', 'Desember 2026', 250000, 0, '-', 'BELUM BAYAR', '', 'SPP Bulan Desember 2026', 'Sistem');

    insertPayment.run('KWT/YABOS/202611/0003', s3, 'Ujian Akhir Sekolah (UAS)', 'Semester Ganjil 2026', 300000, 300000, 'Tunai', 'LUNAS', '2026-11-22', 'Administrasi kartu ujian UAS', 'Sistem');
    insertPayment.run('', s4, 'ANBK/TKA', 'Tahun 2026', 150000, 0, '-', 'BELUM BAYAR', '', 'Biaya pelaksanaan ANBK/TKA', 'Sistem');
    insertPayment.run('', s4, 'Perpisahan', 'Angkatan 2026/2027', 350000, 0, '-', 'BELUM BAYAR', '', 'Kontribusi kegiatan perpisahan kelas XII', 'Sistem');
    insertPayment.run('KWT/YABOS/202605/0014', s5, 'Perpisahan', 'Angkatan 2025/2026', 350000, 350000, 'Tunai', 'LUNAS', '2026-05-18', 'Lunas sebelum kelulusan', 'Sistem');

    const insertTeacher = db.prepare(`
      INSERT INTO teachers (
        niy, kode_guru, nik, nama, tempat_lahir, tanggal_lahir, jabatan, riwayat_pendidikan, bidang_keahlian, no_telepon, status_guru
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertTeacher.run(
      '198405122010011004', 'G-01', '1607111205840001', 'H. Ahmad Alfarizi, S.Pd., M.Pd.', 'Palembang', '1984-05-12',
      JSON.stringify(['Kepala SMK YABOS', 'Guru Pendidikan Agama Islam']),
      JSON.stringify(['S1 Pendidikan Agama Islam UIN Raden Fatah', 'S2 Manajemen Pendidikan UNSRI']),
      'Manajemen Sekolah & Pendidikan Agama', '081273408890', 'Aktif'
    );
    insertTeacher.run(
      '199003212016021002', 'G-02', '1607112103900003', 'Ir. Bagus Setiawan, S.P.', 'Lampung', '1990-03-21',
      JSON.stringify(['Ketua Jurusan ATPH', 'Wali Kelas XII ATPH']),
      JSON.stringify(['S1 Agroteknologi UNILA', 'Profesi Insinyur (Ir.) IPB']),
      'Agribisnis Tanaman Pangan & Hortikultura (ATPH)', '085273119900', 'Aktif'
    );
    insertTeacher.run(
      '199208152018011005', 'G-03', '1607111508920002', 'Rendra Kurniawan, S.T.', 'Banyuasin', '1992-08-15',
      JSON.stringify(['Ketua Jurusan TSM', 'Pembina Ekstrakurikuler Otomotif']),
      JSON.stringify(['S1 Teknik Mesin UMP']),
      'Teknik Sepeda Motor (TSM)', '081366778899', 'Aktif'
    );
    insertTeacher.run(
      '199411022019032007', 'G-04', '1607114211940004', 'Siti Rahmawati, S.E.', 'Banyuasin', '1994-11-02',
      JSON.stringify(['Bendahara Sekolah', 'Guru Kewirausahaan']),
      JSON.stringify(['S1 Akuntansi UIN Raden Fatah']),
      'Administrasi Keuangan & Kewirausahaan', '082288776655', 'Aktif'
    );

    const insertLetter = db.prepare(`
      INSERT INTO letters (
        nomor_surat, jenis_surat, perihal, tujuan, tanggal_surat, lampiran, isi_surat, penandatangan, jabatan_penandatangan, niy_penandatangan, status, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const l1 = insertLetter.run(
      '001/SMK-YABOS/XI/2026',
      'Surat Pengantar PKL',
      'Permohonan Penempatan Praktek Kerja Lapangan (PKL) Siswa TSM',
      'Pimpinan Bengkel Resmi Yamaha Sentosa Banyuasin',
      '2026-11-18',
      '1 Berkas Daftar Nama Siswa',
      'Dengan hormat,\n\nSehubungan dengan program kurikulum SMK YABOS Yayasan Al-Farizi Boarding School Tahun Pelajaran 2026/2027, bersama ini kami mengajukan permohonan penempatan Praktek Kerja Lapangan (PKL) bagi siswa kompetensi keahlian Teknik Sepeda Motor (TSM) periode Januari s.d. Maret 2027.\n\nDemikian surat permohonan ini kami sampaikan. Atas perhatian dan kerja sama Bapak/Ibu, kami ucapkan terima kasih.',
      'H. Ahmad Alfarizi, S.Pd., M.Pd.',
      'Kepala SMK YABOS',
      '198405122010011004',
      'Terkirim',
      'Sistem'
    ).lastInsertRowid;

    const insertMailLog = db.prepare(`
      INSERT INTO mail_logs (
        type, no_agenda, nomor_surat, tanggal_surat, tanggal_catat, pengirim_atau_tujuan, perihal, sifat, keterangan, source_letter_id, lampiran_file
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertMailLog.run(
      'KELUAR',
      'SK-2026/001',
      '001/SMK-YABOS/XI/2026',
      '2026-11-18',
      '2026-11-18',
      'Pimpinan Bengkel Resmi Yamaha Sentosa Banyuasin',
      'Permohonan Penempatan Praktek Kerja Lapangan (PKL) Siswa TSM',
      'Penting',
      'Tercatat otomatis dari modul Surat Menyurat',
      l1,
      ''
    );

    insertMailLog.run(
      'MASUK',
      'SM-2026/001',
      '421.5/1142/DISDIK-SS/2026',
      '2026-11-24',
      '2026-11-25',
      'Dinas Pendidikan Provinsi Sumatera Selatan',
      'Undangan Sosialisasi Pelaksanaan ANBK dan UKK SMK Tahun 2026/2027',
      'Segera',
      'Disposisi ke Waka Kurikulum & Operator Sekolah',
      null,
      ''
    );

    const insertReminder = db.prepare(`
      INSERT INTO reminders (title, date_str, category, is_done) VALUES (?, ?, ?, ?)
    `);
    insertReminder.run('Batas Pembayaran SPP Desember 2026', '2026-12-10', 'Keuangan', 0);
    insertReminder.run('Verifikasi Peserta UKK ATPH & TSM', '2026-12-15', 'Akademik', 0);
    insertReminder.run('Pengiriman Surat Edaran Libur Semester', '2026-12-19', 'Surat', 0);
  }
}

export default db;
