/**
 * ============================================================================
 * SMK YABOS (Yayasan Al-Farizi Boarding School)
 * Google Apps Script + Google Sheets Backend (Siap Deploy Web App)
 * ============================================================================
 * Cara Deploy Singkat:
 * 1. Buka Google Sheets baru (atau buat Apps Script di script.google.com).
 * 2. Klik Ekstensi -> Apps Script.
 * 3. Paste isi file ini ke Code.gs, lalu buat file HTML bernama "index" (index.html)
 *    dan paste isi file apps-script/index.html ke dalamnya.
 * 4. Klik Terapkan (Deploy) -> Deployment Baru -> Aplikasi Web:
 *    - Jalankan sebagai: Saya (USER_DEPLOYING)
 *    - Yang memiliki akses: Siapa saja (ANYONE)
 * 5. Buka URL Web App yang muncul! Sheet database otomatis dibuat & diisi.
 * ============================================================================
 */

const SHEET_SCHEMAS = {
  users: ['id', 'username', 'password_hash', 'full_name', 'role', 'status', 'photo', 'created_at'],
  school_settings: [
    'id',
    'yayasan_name',
    'school_name',
    'address',
    'email',
    'npsn',
    'website',
    'phone',
    'headmaster_name',
    'headmaster_niy',
    'treasurer_name',
    'treasurer_niy',
    'logo_url',
    'headmaster_signature_url',
    'treasurer_signature_url',
    'stamp_url',
    'extra_signers',
    'updated_at',
  ],
  students: [
    'id',
    'nisn',
    'nipd',
    'nama',
    'jurusan',
    'kelas',
    'tempat_lahir',
    'tanggal_lahir',
    'alamat',
    'nama_ayah',
    'nama_ibu',
    'no_telepon',
    'asal_sekolah',
    'tahun_masuk',
    'tahun_lulus',
    'status_siswa',
    'foto',
    'dokumen_pendaftaran',
    'created_at',
  ],
  payments: [
    'id',
    'receipt_no',
    'student_id',
    'category',
    'period_label',
    'amount',
    'paid_amount',
    'payment_method',
    'status',
    'paid_at',
    'notes',
    'created_by',
    'created_at',
  ],
  teachers: [
    'id',
    'niy',
    'kode_guru',
    'nik',
    'nama',
    'tempat_lahir',
    'tanggal_lahir',
    'jabatan',
    'riwayat_pendidikan',
    'bidang_keahlian',
    'no_telepon',
    'status_guru',
    'foto',
    'created_at',
  ],
  letters: [
    'id',
    'nomor_surat',
    'jenis_surat',
    'perihal',
    'tujuan',
    'tempat_surat',
    'tanggal_surat',
    'lampiran',
    'isi_surat',
    'penandatangan',
    'jabatan_penandatangan',
    'niy_penandatangan',
    'signers',
    'status',
    'created_by',
    'created_at',
  ],
  mail_logs: [
    'id',
    'type',
    'no_agenda',
    'nomor_surat',
    'tanggal_surat',
    'tanggal_catat',
    'pengirim_atau_tujuan',
    'perihal',
    'sifat',
    'keterangan',
    'source_letter_id',
    'lampiran_file',
    'created_at',
  ],
  reminders: ['id', 'title', 'date_str', 'category', 'is_done', 'created_at'],
  letter_templates: [
    'id',
    'name',
    'default_perihal',
    'default_tujuan',
    'default_tempat',
    'default_lampiran',
    'default_isi',
    'default_signers',
    'created_at',
  ],
  _media_chunks: ['chunk_id', 'seq', 'data'],
};

const NUMERIC_COLS = {
  id: true,
  student_id: true,
  amount: true,
  paid_amount: true,
  is_done: true,
  source_letter_id: true,
  seq: true,
};

const MEDIA_CHUNK_PREFIX = '@CHUNK:';
const CELL_CHUNK_THRESHOLD = 42000;
const CELL_CHUNK_SIZE = 38000;

function onOpen() {
  try {
    SpreadsheetApp.getUi()
      .createMenu('SMK YABOS')
      .addItem('Inisialisasi / Cek Database Sheet', 'initSheetDatabase')
      .addToUi();
  } catch (e) {
    // ignore outside spreadsheet UI context
  }
}

function doGet() {
  ensureInitialized_();
  return HtmlService.createHtmlOutputFromFile('index')
    .setTitle('SMK YABOS - Sistem Administrasi Sekolah')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function ensureInitialized_() {
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty('DB_INITIALIZED') === '1') {
    const ss = getSpreadsheet_();
    if (ss.getSheetByName('students') && ss.getSheetByName('school_settings')) {
      return ss;
    }
  }
  const lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    initSheetDatabase();
    props.setProperty('DB_INITIALIZED', '1');
    return getSpreadsheet_();
  } finally {
    lock.releaseLock();
  }
}

function setSpreadsheetId(spreadsheetId) {
  PropertiesService.getScriptProperties().setProperty('SPREADSHEET_ID', String(spreadsheetId || '').trim());
}

function getSpreadsheet_() {
  const props = PropertiesService.getScriptProperties();
  const savedId = props.getProperty('SPREADSHEET_ID');
  if (savedId) {
    try {
      return SpreadsheetApp.openById(savedId);
    } catch (e) {
      // fallback below
    }
  }
  const active = SpreadsheetApp.getActiveSpreadsheet();
  if (active) {
    props.setProperty('SPREADSHEET_ID', active.getId());
    return active;
  }
  const created = SpreadsheetApp.create('Database SMK YABOS');
  props.setProperty('SPREADSHEET_ID', created.getId());
  return created;
}

function getOrCreateSheet_(ss, name) {
  let sheet = ss.getSheetByName(name);
  const cols = SHEET_SCHEMAS[name];
  if (!sheet) {
    sheet = ss.insertSheet(name);
    sheet.getRange(1, 1, 1, cols.length).setValues([cols]);
    sheet.getRange(1, 1, 1, cols.length).setFontWeight('bold').setBackground('#EEF2FA');
    sheet.setFrozenRows(1);
    if (name === '_media_chunks') {
      sheet.hideSheet();
    }
  } else if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, cols.length).setValues([cols]);
  }
  return sheet;
}

function nowIso_() {
  return new Date().toISOString();
}

function todayDate_() {
  return Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy-MM-dd');
}

function yearMonthNow_() {
  return Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyyMM');
}

function getJwtSecret_() {
  const props = PropertiesService.getScriptProperties();
  let secret = props.getProperty('YABOS_GAS_SECRET');
  if (!secret) {
    secret = Utilities.getUuid() + '-' + Utilities.getUuid();
    props.setProperty('YABOS_GAS_SECRET', secret);
  }
  return secret;
}

function bytesToHex_(bytes) {
  return bytes
    .map(function (b) {
      const v = (b < 0 ? b + 256 : b).toString(16);
      return v.length === 1 ? '0' + v : v;
    })
    .join('');
}

function hashPassword_(password, existingSalt) {
  const salt = existingSalt || Utilities.getUuid().replace(/-/g, '').slice(0, 16);
  const digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + ':' + String(password));
  return salt + '$' + bytesToHex_(digest);
}

function verifyPassword_(password, storedHash) {
  if (!storedHash || storedHash.indexOf('$') === -1) return false;
  const parts = storedHash.split('$');
  const salt = parts[0];
  const expected = hashPassword_(password, salt);
  return expected === storedHash;
}

function createSessionToken_(payload) {
  const data = Object.assign({}, payload, { exp: Date.now() + 7 * 24 * 60 * 60 * 1000 });
  const encoded = Utilities.base64EncodeWebSafe(JSON.stringify(data));
  const sigBytes = Utilities.computeHmacSha256Signature(encoded, getJwtSecret_());
  const sig = Utilities.base64EncodeWebSafe(sigBytes);
  return encoded + '.' + sig;
}

function verifySessionToken_(token) {
  if (!token || typeof token !== 'string' || token.indexOf('.') === -1) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const encoded = parts[0];
  const sig = parts[1];
  const expectedSig = Utilities.base64EncodeWebSafe(
    Utilities.computeHmacSha256Signature(encoded, getJwtSecret_())
  );
  if (sig !== expectedSig) return null;
  try {
    const jsonStr = Utilities.newBlob(Utilities.base64DecodeWebSafe(encoded)).getDataAsString('UTF-8');
    const payload = JSON.parse(jsonStr);
    if (!payload.exp || Date.now() > payload.exp) return null;
    return payload;
  } catch (e) {
    return null;
  }
}

function packMediaValue_(ss, val) {
  const str = String(val === undefined || val === null ? '' : val);
  if (str.length <= CELL_CHUNK_THRESHOLD) return str;
  const chunkId = Utilities.getUuid();
  const sheet = getOrCreateSheet_(ss, '_media_chunks');
  const rows = [];
  let seq = 0;
  for (let i = 0; i < str.length; i += CELL_CHUNK_SIZE) {
    rows.push([chunkId, seq++, str.slice(i, i + CELL_CHUNK_SIZE)]);
  }
  const startRow = sheet.getLastRow() + 1;
  const range = sheet.getRange(startRow, 1, rows.length, 3);
  range.setNumberFormat('@');
  range.setValues(rows);
  return MEDIA_CHUNK_PREFIX + chunkId;
}

function loadChunkMap_(ss) {
  const sheet = ss.getSheetByName('_media_chunks');
  const map = {};
  if (!sheet || sheet.getLastRow() <= 1) return map;
  const values = sheet.getRange(2, 1, sheet.getLastRow() - 1, 3).getValues();
  const grouped = {};
  for (let i = 0; i < values.length; i++) {
    const cid = String(values[i][0] || '');
    const seq = Number(values[i][1] || 0);
    const data = String(values[i][2] || '');
    if (!cid) continue;
    if (!grouped[cid]) grouped[cid] = [];
    grouped[cid].push({ seq: seq, data: data });
  }
  Object.keys(grouped).forEach(function (cid) {
    grouped[cid].sort(function (a, b) {
      return a.seq - b.seq;
    });
    map[cid] = grouped[cid].map(function (item) {
      return item.data;
    }).join('');
  });
  return map;
}

function deleteChunkIfPresent_(ss, rawVal) {
  const str = String(rawVal || '');
  if (str.indexOf(MEDIA_CHUNK_PREFIX) !== 0) return;
  const chunkId = str.slice(MEDIA_CHUNK_PREFIX.length);
  const sheet = ss.getSheetByName('_media_chunks');
  if (!sheet || sheet.getLastRow() <= 1) return;
  const lastRow = sheet.getLastRow();
  const ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
  for (let r = ids.length - 1; r >= 0; r--) {
    if (String(ids[r][0]) === chunkId) {
      sheet.deleteRow(r + 2);
    }
  }
}

function readTable_(ss, name, chunkMapCache) {
  const sheet = getOrCreateSheet_(ss, name);
  const cols = SHEET_SCHEMAS[name];
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return [];

  const values = sheet.getRange(2, 1, lastRow - 1, cols.length).getValues();
  let chunkMap = chunkMapCache || null;

  const result = [];
  for (let r = 0; r < values.length; r++) {
    const rowArr = values[r];
    if (rowArr[0] === '' && rowArr[1] === '') continue;
    const obj = { _rowNumber: r + 2 };
    for (let c = 0; c < cols.length; c++) {
      const col = cols[c];
      let val = rowArr[c];
      if (NUMERIC_COLS[col]) {
        if (val === '' || val === null || val === undefined) {
          obj[col] = col === 'source_letter_id' ? null : 0;
        } else {
          obj[col] = Number(val);
        }
      } else {
        let strVal = val === null || val === undefined ? '' : String(val);
        if (strVal.indexOf(MEDIA_CHUNK_PREFIX) === 0) {
          if (!chunkMap) chunkMap = loadChunkMap_(ss);
          const cid = strVal.slice(MEDIA_CHUNK_PREFIX.length);
          strVal = chunkMap[cid] || '';
        }
        obj[col] = strVal;
      }
    }
    result.push(obj);
  }
  return result;
}

function getNextId_(rows) {
  let maxId = 0;
  for (let i = 0; i < rows.length; i++) {
    const id = Number(rows[i].id || 0);
    if (id > maxId) maxId = id;
  }
  return maxId + 1;
}

function formatRowValues_(ss, cols, record) {
  return cols.map(function (col) {
    const v = record[col];
    if (NUMERIC_COLS[col]) {
      if (col === 'source_letter_id' && (v === null || v === undefined || v === '')) return '';
      return Number(v || 0);
    }
    return packMediaValue_(ss, v === undefined || v === null ? '' : String(v));
  });
}

function insertRow_(ss, name, record) {
  const sheet = getOrCreateSheet_(ss, name);
  const cols = SHEET_SCHEMAS[name];
  const existing = readTable_(ss, name);
  const nextId = record.id ? Number(record.id) : getNextId_(existing);
  const fullRecord = Object.assign({}, record, {
    id: nextId,
    created_at: record.created_at || nowIso_(),
  });
  const rowValues = formatRowValues_(ss, cols, fullRecord);
  const targetRow = sheet.getLastRow() + 1;
  const range = sheet.getRange(targetRow, 1, 1, cols.length);
  // Set plain text format for non-numeric columns to preserve leading zeros
  for (let c = 0; c < cols.length; c++) {
    if (!NUMERIC_COLS[cols[c]]) {
      sheet.getRange(targetRow, c + 1).setNumberFormat('@');
    }
  }
  range.setValues([rowValues]);
  return fullRecord;
}

function updateRowById_(ss, name, id, updater) {
  const sheet = getOrCreateSheet_(ss, name);
  const cols = SHEET_SCHEMAS[name];
  const rows = readTable_(ss, name);
  const target = rows.find(function (r) {
    return Number(r.id) === Number(id);
  });
  if (!target) return null;

  // Clean up old chunks for fields being overwritten
  const rawVals = sheet.getRange(target._rowNumber, 1, 1, cols.length).getValues()[0];
  const updated = Object.assign({}, target, updater);
  for (let c = 0; c < cols.length; c++) {
    const col = cols[c];
    if (!NUMERIC_COLS[col] && updater[col] !== undefined) {
      deleteChunkIfPresent_(ss, rawVals[c]);
    }
  }

  const rowValues = formatRowValues_(ss, cols, updated);
  const range = sheet.getRange(target._rowNumber, 1, 1, cols.length);
  for (let c = 0; c < cols.length; c++) {
    if (!NUMERIC_COLS[cols[c]]) {
      sheet.getRange(target._rowNumber, c + 1).setNumberFormat('@');
    }
  }
  range.setValues([rowValues]);
  delete updated._rowNumber;
  return updated;
}

function deleteRowsWhere_(ss, name, predicate) {
  const sheet = getOrCreateSheet_(ss, name);
  const cols = SHEET_SCHEMAS[name];
  const rows = readTable_(ss, name);
  const toDelete = rows.filter(predicate).sort(function (a, b) {
    return b._rowNumber - a._rowNumber;
  });
  for (let i = 0; i < toDelete.length; i++) {
    const rowNum = toDelete[i]._rowNumber;
    const rawVals = sheet.getRange(rowNum, 1, 1, cols.length).getValues()[0];
    for (let c = 0; c < cols.length; c++) {
      deleteChunkIfPresent_(ss, rawVals[c]);
    }
    sheet.deleteRow(rowNum);
  }
  return toDelete.length;
}

function stripInternal_(row) {
  const copy = Object.assign({}, row);
  delete copy._rowNumber;
  return copy;
}

function initSheetDatabase() {
  const ss = getSpreadsheet_();
  Object.keys(SHEET_SCHEMAS).forEach(function (name) {
    getOrCreateSheet_(ss, name);
  });

  // 1. Seed default letter templates
  const templates = readTable_(ss, 'letter_templates');
  if (templates.length === 0) {
    const defaultTemplates = [
      {
        name: 'Surat Keterangan Aktif Siswa',
        default_perihal: 'Surat Keterangan Siswa Aktif',
        default_tujuan: 'Orang Tua / Wali Siswa & Instansi Terkait',
        default_tempat: 'Sri Agung',
        default_lampiran: '-',
        default_isi:
          'Yang bertanda tangan di bawah ini Kepala SMK YABOS Yayasan Al-Farizi Boarding School menerangkan bahwa:\n\nNama Siswa : [Nama Lengkap Siswa]\nNISN       : [NISN]\nKelas      : [Kelas / Jurusan]\n\nAdalah benar peserta didik aktif SMK YABOS pada Tahun Pelajaran 2026/2027 dan berkelakuan baik selama menempuh pendidikan.\n\nDemikian surat keterangan ini dibuat dengan sebenarnya untuk dapat dipergunakan sebagaimana mestinya.',
        default_signers: '[]',
      },
      {
        name: 'Surat Pengantar PKL',
        default_perihal: 'Permohonan Penempatan Praktek Kerja Lapangan (PKL)',
        default_tujuan: 'Pimpinan Dunia Usaha / Dunia Industri (DU/DI)',
        default_tempat: 'Sri Agung',
        default_lampiran: '1 Berkas Daftar Nama Siswa',
        default_isi:
          'Dengan hormat,\n\nSehubungan dengan pelaksanaan program kurikulum sekolah kejuruan di SMK YABOS, bersama ini kami mengajukan permohonan penempatan Praktek Kerja Lapangan (PKL) bagi siswa kami kompetensi keahlian ATPH / TSM.\n\nAdapun pelaksanaan PKL direncanakan berlangsung selama 3 (tiga) bulan. Besar harapan kami Bapak/Ibu berkenan menerima dan membimbing siswa kami.\n\nAtas perhatian dan kerja sama yang baik, kami ucapkan terima kasih.',
        default_signers: '[]',
      },
      {
        name: 'Surat Panggilan Orang Tua',
        default_perihal: 'Undangan Pertemuan Orang Tua / Wali Siswa',
        default_tujuan: 'Bapak/Ibu Orang Tua / Wali Siswa',
        default_tempat: 'Sri Agung',
        default_lampiran: '-',
        default_isi:
          "Assalamu'alaikum Wr. Wb.\n\nDengan hormat, kami mengharapkan kehadiran Bapak/Ibu Orang Tua / Wali Siswa SMK YABOS pada:\n\nHari / Tanggal : [Hari, Tanggal]\nWaktu          : 09.00 WIB s.d. Selesai\nTempat         : Ruang Pertemuan SMK YABOS\nKeperluan      : Pembahasan Perkembangan Akademik & Administrasi Siswa\n\nMengingat pentingnya hal tersebut, kami mohon kehadiran Bapak/Ibu tepat pada waktunya. Wassalamu'alaikum Wr. Wb.",
        default_signers: '[]',
      },
      {
        name: 'Surat Tugas Guru',
        default_perihal: 'Surat Tugas Pendidik / Tenaga Kependidikan',
        default_tujuan: 'Yang Bersangkutan / Instansi Tujuan',
        default_tempat: 'Sri Agung',
        default_lampiran: '-',
        default_isi:
          'Kepala SMK YABOS Yayasan Al-Farizi Boarding School menugaskan kepada:\n\nNama     : [Nama Guru]\nNIY      : [NIY]\nJabatan  : Guru Mata Pelajaran\n\nUntuk melaksanakan tugas kedinasan / pendampingan kegiatan sekolah sesuai jadwal yang telah ditetapkan.\n\nDemikian surat tugas ini diterbitkan untuk dilaksanakan dengan penuh tanggung jawab.',
        default_signers: '[]',
      },
      {
        name: 'Surat Keluar Umum',
        default_perihal: 'Pemberitahuan Resmi Sekolah',
        default_tujuan: 'Pihak Terkait',
        default_tempat: 'Sri Agung',
        default_lampiran: '-',
        default_isi:
          'Dengan hormat,\n\nMelalui surat ini kami sampaikan informasi resmi dari SMK YABOS Yayasan Al-Farizi Boarding School terkait pelaksanaan kegiatan sekolah.\n\nDemikian surat ini disampaikan, atas perhatian dan kerja samanya kami ucapkan terima kasih.',
        default_signers: '[]',
      },
    ];
    defaultTemplates.forEach(function (t) {
      insertRow_(ss, 'letter_templates', t);
    });
  }

  // 2. Seed default Kop Surat settings
  const settings = readTable_(ss, 'school_settings');
  if (settings.length === 0) {
    insertRow_(ss, 'school_settings', {
      id: 1,
      yayasan_name: 'YAYASAN AL-FARIZI BOARDING SCHOOL (YABOS)',
      school_name: 'SMK YABOS',
      address:
        'Jl. Srikandi RT. 002 RW. 003 Desa Sri Agung Primer 3 Kec. Karang Agung Ilir Kab. Banyuasin Sumatera Selatan 30971',
      email: 'smkyaboskai@gmail.com',
      npsn: '70005494',
      website: 'http://smkyaboskai.sch.id/',
      phone: '0812-7340-8890',
      headmaster_name: 'H. Ahmad Alfarizi, S.Pd., M.Pd.',
      headmaster_niy: '198405122010011004',
      treasurer_name: 'Siti Rahmawati, S.E.',
      treasurer_niy: '199411022019032007',
      logo_url: '',
      headmaster_signature_url: '',
      treasurer_signature_url: '',
      stamp_url: '',
      extra_signers: '[]',
      updated_at: nowIso_(),
    });
  }

  // 3. Seed sample students, payments, teachers, letters, mail_logs, reminders when students empty
  const students = readTable_(ss, 'students');
  if (students.length === 0) {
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

    const s1 = insertRow_(ss, 'students', {
      nisn: '0084512901',
      nipd: '2425001',
      nama: 'Ahmad Fauzan Pratama',
      jurusan: 'Agribisnis Tanaman Pangan dan Hortikultura (ATPH)',
      kelas: 'XII ATPH',
      tempat_lahir: 'Banyuasin',
      tanggal_lahir: '2008-04-14',
      alamat: 'Desa Sri Agung Primer 3 Kec. Karang Agung Ilir',
      nama_ayah: 'Hendra Wijaya',
      nama_ibu: 'Nurhayati',
      no_telepon: '085267112340',
      asal_sekolah: 'SMPN 1 Karang Agung Ilir',
      tahun_masuk: '2024',
      tahun_lulus: '',
      status_siswa: 'AKTIF',
      foto: '',
      dokumen_pendaftaran: docFull,
    });
    const s2 = insertRow_(ss, 'students', {
      nisn: '0093124578',
      nipd: '2526012',
      nama: 'Rizky Maulana Saputra',
      jurusan: 'Teknik Sepeda Motor (TSM)',
      kelas: 'XI TSM',
      tempat_lahir: 'Palembang',
      tanggal_lahir: '2009-08-22',
      alamat: 'Desa Sumber Rejeki Primer 5 Kec. Karang Agung Ilir',
      nama_ayah: 'Supriyadi',
      nama_ibu: 'Sri Wahyuni',
      no_telepon: '081377889012',
      asal_sekolah: 'MTs Al-Farizi Banyuasin',
      tahun_masuk: '2025',
      tahun_lulus: '',
      status_siswa: 'AKTIF',
      foto: '',
      dokumen_pendaftaran: docPartial,
    });
    const s3 = insertRow_(ss, 'students', {
      nisn: '0102938475',
      nipd: '2627003',
      nama: 'Nadia Putri Lestari',
      jurusan: 'Agribisnis Tanaman Pangan dan Hortikultura (ATPH)',
      kelas: 'X ATPH',
      tempat_lahir: 'Banyuasin',
      tanggal_lahir: '2010-02-11',
      alamat: 'Jl. Srikandi RT 004 Desa Sri Agung',
      nama_ayah: 'Budi Santoso',
      nama_ibu: 'Aminah',
      no_telepon: '082188993344',
      asal_sekolah: 'SMPN 2 Karang Agung Ilir',
      tahun_masuk: '2026',
      tahun_lulus: '',
      status_siswa: 'AKTIF',
      foto: '',
      dokumen_pendaftaran: docPartial,
    });
    const s4 = insertRow_(ss, 'students', {
      nisn: '0097781234',
      nipd: '2526019',
      nama: 'Dimas Aditya Putra',
      jurusan: 'Teknik Sepeda Motor (TSM)',
      kelas: 'XII TSM',
      tempat_lahir: 'Musi Banyuasin',
      tanggal_lahir: '2008-11-05',
      alamat: 'Desa Maju Jaya Primer 2 Kec. Karang Agung Ilir',
      nama_ayah: 'Slamet Riyadi',
      nama_ibu: 'Kartini',
      no_telepon: '085344556677',
      asal_sekolah: 'SMPN 1 Karang Agung Ilir',
      tahun_masuk: '2024',
      tahun_lulus: '',
      status_siswa: 'AKTIF',
      foto: '',
      dokumen_pendaftaran: docFull,
    });
    const s5 = insertRow_(ss, 'students', {
      nisn: '0071122334',
      nipd: '2324008',
      nama: 'Siti Aisyah',
      jurusan: 'Agribisnis Tanaman Pangan dan Hortikultura (ATPH)',
      kelas: 'XII ATPH',
      tempat_lahir: 'Banyuasin',
      tanggal_lahir: '2007-06-19',
      alamat: 'Desa Tabala Jaya Kec. Karang Agung Ilir',
      nama_ayah: 'M. Yusuf',
      nama_ibu: 'Halimah',
      no_telepon: '081299887711',
      asal_sekolah: 'MTs Darussalam',
      tahun_masuk: '2023',
      tahun_lulus: '2026',
      status_siswa: 'LULUS/ALUMNI',
      foto: '',
      dokumen_pendaftaran: docFull,
    });

    const samplePayments = [
      { receipt_no: 'KWT/YABOS/202611/0001', student_id: s1.id, category: 'Iuran Bulanan', period_label: 'November 2026', amount: 250000, paid_amount: 250000, payment_method: 'Tunai', status: 'LUNAS', paid_at: '2026-11-10', notes: 'Pembayaran SPP tepat waktu', created_by: 'Sistem' },
      { receipt_no: '', student_id: s1.id, category: 'Ujian Kompetensi Keahlian (UKK)', period_label: 'Tahun Ajaran 2026/2027', amount: 450000, paid_amount: 0, payment_method: '-', status: 'BELUM BAYAR', paid_at: '', notes: 'Tagihan UKK Kelas XII ATPH', created_by: 'Sistem' },
      { receipt_no: '', student_id: s1.id, category: 'Iuran Bulanan', period_label: 'Desember 2026', amount: 250000, paid_amount: 0, payment_method: '-', status: 'BELUM BAYAR', paid_at: '', notes: 'SPP Bulan Desember 2026', created_by: 'Sistem' },
      { receipt_no: 'KWT/YABOS/202611/0002', student_id: s2.id, category: 'Praktek Kerja Lapangan (PKL)', period_label: 'Gelombang 1 2026', amount: 600000, paid_amount: 600000, payment_method: 'Transfer Bank', status: 'LUNAS', paid_at: '2026-11-15', notes: 'Lunas biaya pembekalan & monitoring PKL', created_by: 'Sistem' },
      { receipt_no: '', student_id: s2.id, category: 'Iuran Bulanan', period_label: 'Desember 2026', amount: 250000, paid_amount: 0, payment_method: '-', status: 'BELUM BAYAR', paid_at: '', notes: 'SPP Bulan Desember 2026', created_by: 'Sistem' },
      { receipt_no: 'KWT/YABOS/202611/0003', student_id: s3.id, category: 'Ujian Akhir Sekolah (UAS)', period_label: 'Semester Ganjil 2026', amount: 300000, paid_amount: 300000, payment_method: 'Tunai', status: 'LUNAS', paid_at: '2026-11-22', notes: 'Administrasi kartu ujian UAS', created_by: 'Sistem' },
      { receipt_no: '', student_id: s4.id, category: 'ANBK/TKA', period_label: 'Tahun 2026', amount: 150000, paid_amount: 0, payment_method: '-', status: 'BELUM BAYAR', paid_at: '', notes: 'Biaya pelaksanaan ANBK/TKA', created_by: 'Sistem' },
      { receipt_no: '', student_id: s4.id, category: 'Perpisahan', period_label: 'Angkatan 2026/2027', amount: 350000, paid_amount: 0, payment_method: '-', status: 'BELUM BAYAR', paid_at: '', notes: 'Kontribusi kegiatan perpisahan kelas XII', created_by: 'Sistem' },
      { receipt_no: 'KWT/YABOS/202605/0014', student_id: s5.id, category: 'Perpisahan', period_label: 'Angkatan 2025/2026', amount: 350000, paid_amount: 350000, payment_method: 'Tunai', status: 'LUNAS', paid_at: '2026-05-18', notes: 'Lunas sebelum kelulusan', created_by: 'Sistem' },
    ];
    samplePayments.forEach(function (p) {
      insertRow_(ss, 'payments', p);
    });

    const sampleTeachers = [
      { niy: '198405122010011004', kode_guru: 'G-01', nik: '1607111205840001', nama: 'H. Ahmad Alfarizi, S.Pd., M.Pd.', tempat_lahir: 'Palembang', tanggal_lahir: '1984-05-12', jabatan: JSON.stringify(['Kepala SMK YABOS', 'Guru Pendidikan Agama Islam']), riwayat_pendidikan: JSON.stringify(['S1 Pendidikan Agama Islam UIN Raden Fatah', 'S2 Manajemen Pendidikan UNSRI']), bidang_keahlian: 'Manajemen Sekolah & Pendidikan Agama', no_telepon: '081273408890', status_guru: 'Aktif', foto: '' },
      { niy: '199003212016021002', kode_guru: 'G-02', nik: '1607112103900003', nama: 'Ir. Bagus Setiawan, S.P.', tempat_lahir: 'Lampung', tanggal_lahir: '1990-03-21', jabatan: JSON.stringify(['Ketua Jurusan ATPH', 'Wali Kelas XII ATPH']), riwayat_pendidikan: JSON.stringify(['S1 Agroteknologi UNILA', 'Profesi Insinyur (Ir.) IPB']), bidang_keahlian: 'Agribisnis Tanaman Pangan & Hortikultura (ATPH)', no_telepon: '085273119900', status_guru: 'Aktif', foto: '' },
      { niy: '199208152018011005', kode_guru: 'G-03', nik: '1607111508920002', nama: 'Rendra Kurniawan, S.T.', tempat_lahir: 'Banyuasin', tanggal_lahir: '1992-08-15', jabatan: JSON.stringify(['Ketua Jurusan TSM', 'Pembina Ekstrakurikuler Otomotif']), riwayat_pendidikan: JSON.stringify(['S1 Teknik Mesin UMP']), bidang_keahlian: 'Teknik Sepeda Motor (TSM)', no_telepon: '081366778899', status_guru: 'Aktif', foto: '' },
      { niy: '199411022019032007', kode_guru: 'G-04', nik: '1607114211940004', nama: 'Siti Rahmawati, S.E.', tempat_lahir: 'Banyuasin', tanggal_lahir: '1994-11-02', jabatan: JSON.stringify(['Bendahara Sekolah', 'Guru Kewirausahaan']), riwayat_pendidikan: JSON.stringify(['S1 Akuntansi UIN Raden Fatah']), bidang_keahlian: 'Administrasi Keuangan & Kewirausahaan', no_telepon: '082288776655', status_guru: 'Aktif', foto: '' },
    ];
    sampleTeachers.forEach(function (t) {
      insertRow_(ss, 'teachers', t);
    });

    const l1 = insertRow_(ss, 'letters', {
      nomor_surat: '001/SMK-YABOS/XI/2026',
      jenis_surat: 'Surat Pengantar PKL',
      perihal: 'Permohonan Penempatan Praktek Kerja Lapangan (PKL) Siswa TSM',
      tujuan: 'Pimpinan Bengkel Resmi Yamaha Sentosa Banyuasin',
      tempat_surat: 'Sri Agung',
      tanggal_surat: '2026-11-18',
      lampiran: '1 Berkas Daftar Nama Siswa',
      isi_surat:
        'Dengan hormat,\n\nSehubungan dengan program kurikulum SMK YABOS Yayasan Al-Farizi Boarding School Tahun Pelajaran 2026/2027, bersama ini kami mengajukan permohonan penempatan Praktek Kerja Lapangan (PKL) bagi siswa kompetensi keahlian Teknik Sepeda Motor (TSM) periode Januari s.d. Maret 2027.\n\nDemikian surat permohonan ini kami sampaikan. Atas perhatian dan kerja sama Bapak/Ibu, kami ucapkan terima kasih.',
      penandatangan: 'H. Ahmad Alfarizi, S.Pd., M.Pd.',
      jabatan_penandatangan: 'Kepala SMK YABOS',
      niy_penandatangan: '198405122010011004',
      signers: '[]',
      status: 'Terkirim',
      created_by: 'Sistem',
    });

    insertRow_(ss, 'mail_logs', {
      type: 'KELUAR',
      no_agenda: 'SK-2026/001',
      nomor_surat: '001/SMK-YABOS/XI/2026',
      tanggal_surat: '2026-11-18',
      tanggal_catat: '2026-11-18',
      pengirim_atau_tujuan: 'Pimpinan Bengkel Resmi Yamaha Sentosa Banyuasin',
      perihal: 'Permohonan Penempatan Praktek Kerja Lapangan (PKL) Siswa TSM',
      sifat: 'Penting',
      keterangan: 'Tercatat otomatis dari modul Surat Menyurat',
      source_letter_id: l1.id,
      lampiran_file: '',
    });

    insertRow_(ss, 'mail_logs', {
      type: 'MASUK',
      no_agenda: 'SM-2026/001',
      nomor_surat: '421.5/1142/DISDIK-SS/2026',
      tanggal_surat: '2026-11-24',
      tanggal_catat: '2026-11-25',
      pengirim_atau_tujuan: 'Dinas Pendidikan Provinsi Sumatera Selatan',
      perihal: 'Undangan Sosialisasi Pelaksanaan ANBK dan UKK SMK Tahun 2026/2027',
      sifat: 'Segera',
      keterangan: 'Disposisi ke Waka Kurikulum & Operator Sekolah',
      source_letter_id: null,
      lampiran_file: '',
    });

    insertRow_(ss, 'reminders', { title: 'Batas Pembayaran SPP Desember 2026', date_str: '2026-12-10', category: 'Keuangan', is_done: 0 });
    insertRow_(ss, 'reminders', { title: 'Verifikasi Peserta UKK ATPH & TSM', date_str: '2026-12-15', category: 'Akademik', is_done: 0 });
    insertRow_(ss, 'reminders', { title: 'Pengiriman Surat Edaran Libur Semester', date_str: '2026-12-19', category: 'Surat', is_done: 0 });
  }
}

// ---------- PARSERS & HELPERS ----------

function parseJsonArray_(raw) {
  if (Array.isArray(raw)) return raw;
  try {
    const p = JSON.parse(String(raw || '[]'));
    return Array.isArray(p) ? p : [];
  } catch (e) {
    return [];
  }
}

function parseStringList_(raw) {
  if (Array.isArray(raw)) {
    return raw.map(function (x) { return String(x || '').trim(); }).filter(Boolean);
  }
  const str = String(raw || '').trim();
  if (!str) return [];
  try {
    const parsed = JSON.parse(str);
    if (Array.isArray(parsed)) {
      return parsed.map(function (x) { return String(x || '').trim(); }).filter(Boolean);
    }
  } catch (e) {
    // fallback
  }
  return str.split(/\r?\n|;/).map(function (s) { return s.trim(); }).filter(Boolean);
}

function serializeDokumen_(input) {
  const obj = input && typeof input === 'object' ? input : {};
  return JSON.stringify({
    ijazah_smp: Boolean(obj.ijazah_smp),
    kartu_keluarga: Boolean(obj.kartu_keluarga),
    ktp_ortu: Boolean(obj.ktp_ortu),
    akta_kelahiran: Boolean(obj.akta_kelahiran),
    formulir: Boolean(obj.formulir),
  });
}

function parseStudentRow_(row) {
  let docs = { ijazah_smp: false, kartu_keluarga: false, ktp_ortu: false, akta_kelahiran: false, formulir: false };
  try {
    const parsed = JSON.parse(String(row.dokumen_pendaftaran || '{}'));
    docs = {
      ijazah_smp: Boolean(parsed.ijazah_smp),
      kartu_keluarga: Boolean(parsed.kartu_keluarga),
      ktp_ortu: Boolean(parsed.ktp_ortu),
      akta_kelahiran: Boolean(parsed.akta_kelahiran),
      formulir: Boolean(parsed.formulir),
    };
  } catch (e) {
    // default false
  }
  const clean = stripInternal_(row);
  clean.dokumen_pendaftaran = docs;
  return clean;
}

function parseTeacherRow_(row) {
  const clean = stripInternal_(row);
  clean.jabatan = parseStringList_(clean.jabatan);
  clean.riwayat_pendidikan = parseStringList_(clean.riwayat_pendidikan);
  clean.foto = String(clean.foto || '');
  return clean;
}

function parseLetterRow_(row) {
  const clean = stripInternal_(row);
  clean.tempat_surat = String(clean.tempat_surat || 'Sri Agung');
  clean.signers = parseJsonArray_(clean.signers);
  return clean;
}

function parseTemplateRow_(row) {
  const clean = stripInternal_(row);
  clean.default_tempat = String(clean.default_tempat || 'Sri Agung');
  clean.default_signers = parseJsonArray_(clean.default_signers);
  return clean;
}

function parseSchoolSettingsRow_(row) {
  const clean = stripInternal_(row);
  clean.treasurer_niy = String(clean.treasurer_niy || '');
  clean.headmaster_signature_url = String(clean.headmaster_signature_url || '');
  clean.treasurer_signature_url = String(clean.treasurer_signature_url || '');
  clean.stamp_url = String(clean.stamp_url || '');
  clean.extra_signers = parseJsonArray_(clean.extra_signers);
  return clean;
}

function sanitizeUser_(u) {
  const clean = stripInternal_(u);
  delete clean.password_hash;
  return clean;
}

function enrichPayment_(p, studentMap) {
  const s = studentMap[String(p.student_id)] || {};
  const clean = stripInternal_(p);
  clean.student_name = s.nama || '-';
  clean.student_nisn = s.nisn || '';
  clean.student_nipd = s.nipd || '';
  clean.student_kelas = s.kelas || '';
  clean.student_jurusan = s.jurusan || '';
  return clean;
}

function generateReceiptNo_(payments) {
  const ym = yearMonthNow_();
  let lunasCount = 0;
  for (let i = 0; i < payments.length; i++) {
    if (payments[i].status === 'LUNAS') lunasCount++;
  }
  const seq = String(lunasCount + 1).padStart(4, '0');
  return 'KWT/YABOS/' + ym + '/' + seq;
}

function nextAgendaNo_(mailLogs, type) {
  const prefix = type === 'MASUK' ? 'SM' : 'SK';
  const year = Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy');
  let count = 0;
  for (let i = 0; i < mailLogs.length; i++) {
    if (mailLogs[i].type === type) count++;
  }
  return prefix + '-' + year + '/' + String(count + 1).padStart(3, '0');
}

function parsePathAndQuery_(pathWithQuery) {
  const qIdx = pathWithQuery.indexOf('?');
  const path = qIdx >= 0 ? pathWithQuery.slice(0, qIdx) : pathWithQuery;
  const query = {};
  if (qIdx >= 0) {
    const qs = pathWithQuery.slice(qIdx + 1);
    qs.split('&').forEach(function (pair) {
      if (!pair) return;
      const eq = pair.indexOf('=');
      const k = decodeURIComponent((eq >= 0 ? pair.slice(0, eq) : pair).replace(/\+/g, ' '));
      const v = decodeURIComponent((eq >= 0 ? pair.slice(eq + 1) : '').replace(/\+/g, ' '));
      query[k] = v;
    });
  }
  return { path: path, query: query };
}

function jsonResp_(status, payload) {
  if (status >= 400) {
    return JSON.stringify({ status: status, error: payload && payload.error ? payload.error : String(payload || 'Error') });
  }
  return JSON.stringify({ status: status, data: payload });
}

// ---------- MAIN API DISPATCHER ----------

function gasApiDispatch(method, pathWithQuery, bodyJson, token) {
  const upperMethod = String(method || 'GET').toUpperCase();
  const useLock = upperMethod !== 'GET';
  let lock = null;
  if (useLock) {
    lock = LockService.getScriptLock();
    lock.waitLock(20000);
  }

  try {
    const ss = useLock ? (initSheetDatabase(), getSpreadsheet_()) : ensureInitialized_();
    const parsed = parsePathAndQuery_(String(pathWithQuery || ''));
    const path = parsed.path;
    const query = parsed.query;
    const body = bodyJson ? (typeof bodyJson === 'string' ? JSON.parse(bodyJson) : bodyJson) : {};

    // Public routes
    if (upperMethod === 'GET' && path === '/api/auth/status') {
      const users = readTable_(ss, 'users');
      return jsonResp_(200, { needsBootstrap: users.length === 0, hasEnvAdmin: false });
    }

    if (upperMethod === 'GET' && path === '/api/school-settings') {
      const rows = readTable_(ss, 'school_settings');
      return jsonResp_(200, rows[0] ? parseSchoolSettingsRow_(rows[0]) : {});
    }

    if (upperMethod === 'POST' && path === '/api/auth/bootstrap') {
      const users = readTable_(ss, 'users');
      if (users.length > 0) {
        return jsonResp_(403, { error: 'Akun administrator sudah diaktifkan. Silakan login.' });
      }
      const username = String(body.username || '').trim();
      const fullName = String(body.full_name || '').trim();
      const password = String(body.password || '');
      if (username.length < 3 || fullName.length < 2 || password.length < 6) {
        return jsonResp_(400, { error: 'ID Pengguna minimal 3 karakter, Nama minimal 2 karakter, dan Kata Sandi minimal 6 karakter.' });
      }
      const created = insertRow_(ss, 'users', {
        username: username,
        password_hash: hashPassword_(password),
        full_name: fullName,
        role: 'Administrator',
        status: 'Aktif',
        photo: '',
      });
      const safeUser = sanitizeUser_(created);
      const tok = createSessionToken_({ userId: safeUser.id, username: safeUser.username, role: safeUser.role });
      return jsonResp_(201, { token: tok, user: safeUser });
    }

    if (upperMethod === 'POST' && path === '/api/auth/login') {
      const username = String(body.username || '').trim();
      const password = String(body.password || '');
      if (!username || !password) {
        return jsonResp_(400, { error: 'Masukkan ID Pengguna dan Kata Sandi.' });
      }
      const users = readTable_(ss, 'users');
      const userRow = users.find(function (u) {
        return String(u.username) === username;
      });
      if (!userRow || !verifyPassword_(password, userRow.password_hash)) {
        return jsonResp_(401, { error: 'ID Pengguna atau Kata Sandi salah.' });
      }
      if (userRow.status !== 'Aktif') {
        return jsonResp_(403, { error: 'Akun Anda sedang dinonaktifkan. Hubungi Administrator.' });
      }
      const tok = createSessionToken_({ userId: userRow.id, username: userRow.username, role: userRow.role });
      return jsonResp_(200, { token: tok, user: sanitizeUser_(userRow) });
    }

    // Require auth for all remaining endpoints
    const authUser = verifySessionToken_(token);
    if (!authUser) {
      return jsonResp_(401, { error: 'Sesi kedaluwarsa. Silakan login kembali.' });
    }

    if (upperMethod === 'GET' && path === '/api/auth/me') {
      const users = readTable_(ss, 'users');
      const u = users.find(function (x) { return Number(x.id) === Number(authUser.userId); });
      if (!u) return jsonResp_(404, { error: 'Akun tidak ditemukan.' });
      return jsonResp_(200, { user: sanitizeUser_(u) });
    }

    // DASHBOARD
    if (upperMethod === 'GET' && path === '/api/dashboard') {
      const chunkMap = loadChunkMap_(ss);
      const students = readTable_(ss, 'students', chunkMap);
      const teachers = readTable_(ss, 'teachers', chunkMap);
      const payments = readTable_(ss, 'payments', chunkMap);
      const mailLogs = readTable_(ss, 'mail_logs', chunkMap);
      const reminders = readTable_(ss, 'reminders', chunkMap);

      const studentMap = {};
      let totalStudents = 0, atphCount = 0, tsmCount = 0;
      students.forEach(function (s) {
        studentMap[String(s.id)] = s;
        if (s.status_siswa === 'AKTIF') {
          totalStudents++;
          if (String(s.jurusan).indexOf('ATPH') >= 0) atphCount++;
          if (String(s.jurusan).indexOf('TSM') >= 0) tsmCount++;
        }
      });

      let activeTeachers = 0;
      teachers.forEach(function (t) {
        if (t.status_guru === 'Aktif') activeTeachers++;
      });

      let totalPaid = 0, totalUnpaid = 0, unpaidCount = 0;
      payments.forEach(function (p) {
        if (p.status === 'LUNAS') totalPaid += Number(p.paid_amount || 0);
        else if (p.status === 'BELUM BAYAR') {
          totalUnpaid += Number(p.amount || 0);
          unpaidCount++;
        }
      });

      let mailInCount = 0, mailOutCount = 0;
      mailLogs.forEach(function (m) {
        if (m.type === 'MASUK') mailInCount++;
        else if (m.type === 'KELUAR') mailOutCount++;
      });

      const recentPayments = payments
        .slice()
        .sort(function (a, b) { return Number(b.id) - Number(a.id); })
        .slice(0, 6)
        .map(function (p) { return enrichPayment_(p, studentMap); });

      const sortedReminders = reminders
        .map(stripInternal_)
        .sort(function (a, b) {
          if (Number(a.is_done) !== Number(b.is_done)) return Number(a.is_done) - Number(b.is_done);
          if (a.date_str !== b.date_str) return String(a.date_str).localeCompare(String(b.date_str));
          return Number(b.id) - Number(a.id);
        });

      return jsonResp_(200, {
        stats: {
          totalStudents: totalStudents,
          atphCount: atphCount,
          tsmCount: tsmCount,
          activeTeachers: activeTeachers,
          totalPaid: totalPaid,
          totalUnpaid: totalUnpaid,
          unpaidCount: unpaidCount,
          mailInCount: mailInCount,
          mailOutCount: mailOutCount,
        },
        recentPayments: recentPayments,
        reminders: sortedReminders,
      });
    }

    // REMINDERS
    if (upperMethod === 'POST' && path === '/api/reminders') {
      const title = String(body.title || '').trim();
      const date_str = String(body.date_str || '').trim();
      const category = String(body.category || 'Administrasi').trim();
      if (!title || !date_str) return jsonResp_(400, { error: 'Judul dan tanggal pengingat wajib diisi.' });
      const created = insertRow_(ss, 'reminders', { title: title, date_str: date_str, category: category, is_done: 0 });
      return jsonResp_(201, created);
    }

    let m = path.match(/^\/api\/reminders\/(\d+)$/);
    if (m) {
      const id = Number(m[1]);
      if (upperMethod === 'PATCH') {
        const rows = readTable_(ss, 'reminders');
        const ex = rows.find(function (r) { return Number(r.id) === id; });
        if (!ex) return jsonResp_(404, { error: 'Pengingat tidak ditemukan.' });
        const nextDone = body.is_done !== undefined ? (body.is_done ? 1 : 0) : (ex.is_done ? 0 : 1);
        return jsonResp_(200, updateRowById_(ss, 'reminders', id, { is_done: nextDone }));
      }
      if (upperMethod === 'DELETE') {
        deleteRowsWhere_(ss, 'reminders', function (r) { return Number(r.id) === id; });
        return jsonResp_(200, { ok: true });
      }
    }

    // STUDENTS
    if (upperMethod === 'GET' && path === '/api/students') {
      const chunkMap = loadChunkMap_(ss);
      const students = readTable_(ss, 'students', chunkMap);
      const payments = readTable_(ss, 'payments', chunkMap);
      const q = String(query.q || '').trim().toLowerCase();
      const jurusan = String(query.jurusan || '').trim();
      const status = String(query.status || '').trim();

      const unpaidStats = {};
      payments.forEach(function (p) {
        if (p.status === 'BELUM BAYAR') {
          const sid = String(p.student_id);
          if (!unpaidStats[sid]) unpaidStats[sid] = { count: 0, total: 0 };
          unpaidStats[sid].count++;
          unpaidStats[sid].total += Number(p.amount || 0);
        }
      });

      const filtered = students
        .filter(function (s) {
          if (q) {
            const match =
              String(s.nama).toLowerCase().indexOf(q) >= 0 ||
              String(s.nisn).toLowerCase().indexOf(q) >= 0 ||
              String(s.nipd).toLowerCase().indexOf(q) >= 0 ||
              String(s.kelas).toLowerCase().indexOf(q) >= 0;
            if (!match) return false;
          }
          if (jurusan && s.jurusan !== jurusan) return false;
          if (status && s.status_siswa !== status) return false;
          return true;
        })
        .sort(function (a, b) { return Number(b.id) - Number(a.id); })
        .map(function (s) {
          const parsedRow = parseStudentRow_(s);
          const st = unpaidStats[String(s.id)] || { count: 0, total: 0 };
          parsedRow.unpaid_count = st.count;
          parsedRow.unpaid_total = st.total;
          return parsedRow;
        });

      return jsonResp_(200, filtered);
    }

    m = path.match(/^\/api\/students\/(\d+)\/bills$/);
    if (m && upperMethod === 'GET') {
      const studentId = Number(m[1]);
      const chunkMap = loadChunkMap_(ss);
      const students = readTable_(ss, 'students', chunkMap);
      const student = students.find(function (s) { return Number(s.id) === studentId; });
      if (!student) return jsonResp_(404, { error: 'Siswa tidak ditemukan.' });
      const studentMap = {};
      studentMap[String(student.id)] = student;

      const bills = readTable_(ss, 'payments', chunkMap)
        .filter(function (p) { return Number(p.student_id) === studentId; })
        .sort(function (a, b) {
          const ua = a.status === 'BELUM BAYAR' ? 0 : 1;
          const ub = b.status === 'BELUM BAYAR' ? 0 : 1;
          if (ua !== ub) return ua - ub;
          return Number(b.id) - Number(a.id);
        })
        .map(function (p) { return enrichPayment_(p, studentMap); });

      return jsonResp_(200, { student: parseStudentRow_(student), bills: bills });
    }

    if (upperMethod === 'POST' && path === '/api/students') {
      const nisn = String(body.nisn || '').trim();
      const nama = String(body.nama || '').trim();
      const jurusan = String(body.jurusan || '').trim();
      const kelas = String(body.kelas || '').trim();
      if (!nisn || !nama || !jurusan || !kelas) {
        return jsonResp_(400, { error: 'NISN, Nama, Jurusan, dan Kelas wajib diisi.' });
      }
      const existing = readTable_(ss, 'students');
      if (existing.some(function (s) { return String(s.nisn) === nisn; })) {
        return jsonResp_(409, { error: 'NISN ' + nisn + ' sudah terdaftar.' });
      }
      const created = insertRow_(ss, 'students', {
        nisn: nisn,
        nipd: String(body.nipd || '').trim(),
        nama: nama,
        jurusan: jurusan,
        kelas: kelas,
        tempat_lahir: String(body.tempat_lahir || '').trim(),
        tanggal_lahir: String(body.tanggal_lahir || '').trim(),
        alamat: String(body.alamat || '').trim(),
        nama_ayah: String(body.nama_ayah || '').trim(),
        nama_ibu: String(body.nama_ibu || '').trim(),
        no_telepon: String(body.no_telepon || '').trim(),
        asal_sekolah: String(body.asal_sekolah || '').trim(),
        tahun_masuk: String(body.tahun_masuk || '').trim(),
        tahun_lulus: String(body.tahun_lulus || '').trim(),
        status_siswa: String(body.status_siswa || 'AKTIF').trim(),
        foto: String(body.foto || ''),
        dokumen_pendaftaran: serializeDokumen_(body.dokumen_pendaftaran),
      });
      return jsonResp_(201, parseStudentRow_(created));
    }

    m = path.match(/^\/api\/students\/(\d+)\/documents$/);
    if (m && upperMethod === 'PATCH') {
      const id = Number(m[1]);
      const updated = updateRowById_(ss, 'students', id, {
        dokumen_pendaftaran: serializeDokumen_(body.dokumen_pendaftaran),
      });
      if (!updated) return jsonResp_(404, { error: 'Data siswa tidak ditemukan.' });
      return jsonResp_(200, parseStudentRow_(updated));
    }

    m = path.match(/^\/api\/students\/(\d+)$/);
    if (m) {
      const id = Number(m[1]);
      if (upperMethod === 'PUT') {
        const nisn = String(body.nisn || '').trim();
        const existing = readTable_(ss, 'students');
        if (existing.some(function (s) { return Number(s.id) !== id && String(s.nisn) === nisn; })) {
          return jsonResp_(409, { error: 'NISN sudah digunakan siswa lain.' });
        }
        const updated = updateRowById_(ss, 'students', id, {
          nisn: nisn,
          nipd: String(body.nipd || '').trim(),
          nama: String(body.nama || '').trim(),
          jurusan: String(body.jurusan || '').trim(),
          kelas: String(body.kelas || '').trim(),
          tempat_lahir: String(body.tempat_lahir || '').trim(),
          tanggal_lahir: String(body.tanggal_lahir || '').trim(),
          alamat: String(body.alamat || '').trim(),
          nama_ayah: String(body.nama_ayah || '').trim(),
          nama_ibu: String(body.nama_ibu || '').trim(),
          no_telepon: String(body.no_telepon || '').trim(),
          asal_sekolah: String(body.asal_sekolah || '').trim(),
          tahun_masuk: String(body.tahun_masuk || '').trim(),
          tahun_lulus: String(body.tahun_lulus || '').trim(),
          status_siswa: String(body.status_siswa || 'AKTIF').trim(),
          foto: String(body.foto || ''),
          dokumen_pendaftaran: serializeDokumen_(body.dokumen_pendaftaran),
        });
        if (!updated) return jsonResp_(404, { error: 'Data siswa tidak ditemukan.' });
        return jsonResp_(200, parseStudentRow_(updated));
      }
      if (upperMethod === 'DELETE') {
        deleteRowsWhere_(ss, 'payments', function (p) { return Number(p.student_id) === id; });
        deleteRowsWhere_(ss, 'students', function (s) { return Number(s.id) === id; });
        return jsonResp_(200, { ok: true });
      }
    }

    // PAYMENTS
    if (upperMethod === 'GET' && path === '/api/payments') {
      const chunkMap = loadChunkMap_(ss);
      const students = readTable_(ss, 'students', chunkMap);
      const payments = readTable_(ss, 'payments', chunkMap);
      const studentMap = {};
      students.forEach(function (s) { studentMap[String(s.id)] = s; });

      const q = String(query.q || '').trim().toLowerCase();
      const category = String(query.category || '').trim();
      const status = String(query.status || '').trim();

      const rows = payments
        .map(function (p) { return enrichPayment_(p, studentMap); })
        .filter(function (p) {
          if (q) {
            const match =
              String(p.student_name).toLowerCase().indexOf(q) >= 0 ||
              String(p.student_nisn).toLowerCase().indexOf(q) >= 0 ||
              String(p.receipt_no).toLowerCase().indexOf(q) >= 0 ||
              String(p.period_label).toLowerCase().indexOf(q) >= 0;
            if (!match) return false;
          }
          if (category && p.category !== category) return false;
          if (status && p.status !== status) return false;
          return true;
        })
        .sort(function (a, b) { return Number(b.id) - Number(a.id); });

      return jsonResp_(200, rows);
    }

    if (upperMethod === 'POST' && path === '/api/payments') {
      const studentId = Number(body.student_id);
      const category = String(body.category || '').trim();
      const periodLabel = String(body.period_label || '').trim();
      const amount = Number(body.amount || 0);
      const markAsPaid = body.status === 'LUNAS' || body.pay_now === true;
      const paymentMethod = String(body.payment_method || (markAsPaid ? 'Tunai' : '-')).trim();
      const notes = String(body.notes || '').trim();

      if (!studentId || !category || amount <= 0) {
        return jsonResp_(400, { error: 'Siswa, jenis pembayaran, dan nominal wajib valid.' });
      }
      const students = readTable_(ss, 'students');
      const student = students.find(function (s) { return Number(s.id) === studentId; });
      if (!student) return jsonResp_(404, { error: 'Siswa tidak ditemukan.' });

      const allPayments = readTable_(ss, 'payments');
      const receiptNo = markAsPaid ? generateReceiptNo_(allPayments) : '';
      const status = markAsPaid ? 'LUNAS' : 'BELUM BAYAR';
      const paidAmount = markAsPaid ? amount : 0;
      const paidAt = markAsPaid ? String(body.paid_at || todayDate_()) : '';

      const created = insertRow_(ss, 'payments', {
        receipt_no: receiptNo,
        student_id: studentId,
        category: category,
        period_label: periodLabel,
        amount: amount,
        paid_amount: paidAmount,
        payment_method: paymentMethod,
        status: status,
        paid_at: paidAt,
        notes: notes,
        created_by: authUser.username || 'Admin',
      });
      const sm = {};
      sm[String(student.id)] = student;
      return jsonResp_(201, enrichPayment_(created, sm));
    }

    if (upperMethod === 'POST' && path === '/api/payments/bulk-bill') {
      const category = String(body.category || '').trim();
      const periodLabel = String(body.period_label || '').trim();
      const amount = Number(body.amount || 0);
      const targetKelas = String(body.kelas || '').trim();
      const targetJurusan = String(body.jurusan || '').trim();
      const notes = String(body.notes || '').trim();

      if (!category || amount <= 0) {
        return jsonResp_(400, { error: 'Kategori pembayaran dan nominal harus diisi.' });
      }

      const students = readTable_(ss, 'students').filter(function (s) {
        if (s.status_siswa !== 'AKTIF') return false;
        if (targetJurusan && s.jurusan !== targetJurusan) return false;
        if (targetKelas && s.kelas !== targetKelas) return false;
        return true;
      });
      if (students.length === 0) {
        return jsonResp_(404, { error: 'Tidak ada siswa aktif yang sesuai filter kelas/jurusan.' });
      }

      students.forEach(function (s) {
        insertRow_(ss, 'payments', {
          receipt_no: '',
          student_id: s.id,
          category: category,
          period_label: periodLabel,
          amount: amount,
          paid_amount: 0,
          payment_method: '-',
          status: 'BELUM BAYAR',
          paid_at: '',
          notes: notes,
          created_by: authUser.username || 'Admin',
        });
      });

      return jsonResp_(201, { count: students.length });
    }

    if (upperMethod === 'POST' && path === '/api/payments/iuran-batch') {
      const studentId = Number(body.student_id);
      const rawMonths = Array.isArray(body.months) ? body.months : [];
      const seen = {};
      const months = [];
      rawMonths.forEach(function (mVal) {
        const s = String(mVal || '').trim();
        if (s && !seen[s]) {
          seen[s] = true;
          months.push(s);
        }
      });
      const monthlyAmount = Number(body.monthly_amount || 250000);
      const payNow = body.pay_now !== false;
      const paymentMethod = String(body.payment_method || (payNow ? 'Tunai' : '-')).trim();
      const paidAt = String(body.paid_at || todayDate_()).trim();
      const notes = String(body.notes || '').trim();

      if (!studentId || months.length === 0 || !isFinite(monthlyAmount) || monthlyAmount <= 0) {
        return jsonResp_(400, { error: 'Siswa, daftar bulan, dan nominal iuran per bulan wajib valid.' });
      }

      const students = readTable_(ss, 'students');
      const student = students.find(function (s) { return Number(s.id) === studentId; });
      if (!student) return jsonResp_(404, { error: 'Siswa tidak ditemukan.' });

      const allPayments = readTable_(ss, 'payments');
      const receiptNo = payNow ? generateReceiptNo_(allPayments) : '';
      const processedMonths = [];
      let totalNominal = 0;

      months.forEach(function (monthLabel) {
        const existingList = allPayments.filter(function (p) {
          return (
            Number(p.student_id) === studentId &&
            p.category === 'Iuran Bulanan' &&
            String(p.period_label || '').trim().toLowerCase() === monthLabel.toLowerCase()
          );
        });
        const existing = existingList.length > 0 ? existingList[existingList.length - 1] : null;

        if (payNow) {
          if (existing) {
            if (existing.status === 'LUNAS') return;
            updateRowById_(ss, 'payments', existing.id, {
              receipt_no: receiptNo,
              paid_amount: existing.amount,
              payment_method: paymentMethod,
              status: 'LUNAS',
              paid_at: paidAt,
              notes: notes ? notes : existing.notes,
              created_by: authUser.username || 'Admin',
            });
            processedMonths.push(monthLabel);
            totalNominal += Number(existing.amount || 0);
          } else {
            insertRow_(ss, 'payments', {
              receipt_no: receiptNo,
              student_id: studentId,
              category: 'Iuran Bulanan',
              period_label: monthLabel,
              amount: monthlyAmount,
              paid_amount: monthlyAmount,
              payment_method: paymentMethod,
              status: 'LUNAS',
              paid_at: paidAt,
              notes: notes || 'Pembayaran Iuran Bulanan (' + monthLabel + ')',
              created_by: authUser.username || 'Admin',
            });
            processedMonths.push(monthLabel);
            totalNominal += monthlyAmount;
          }
        } else {
          if (existing) return;
          insertRow_(ss, 'payments', {
            receipt_no: '',
            student_id: studentId,
            category: 'Iuran Bulanan',
            period_label: monthLabel,
            amount: monthlyAmount,
            paid_amount: 0,
            payment_method: '-',
            status: 'BELUM BAYAR',
            paid_at: '',
            notes: notes || 'Tagihan Iuran Bulanan (' + monthLabel + ')',
            created_by: authUser.username || 'Admin',
          });
          processedMonths.push(monthLabel);
          totalNominal += monthlyAmount;
        }
      });

      if (processedMonths.length === 0) {
        return jsonResp_(400, {
          error: payNow
            ? 'Semua bulan yang dipilih sudah berstatus LUNAS.'
            : 'Semua bulan tersebut sudah memiliki data tagihan/pembayaran.',
        });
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
                : processedMonths.length + ' Bulan: ' + processedMonths.join(', '),
            amount: totalNominal,
            paid_amount: totalNominal,
            payment_method: paymentMethod,
            status: 'LUNAS',
            paid_at: paidAt,
            notes: notes || 'Pelunasan Iuran Bulanan (' + processedMonths.length + ' bulan)',
            created_by: authUser.username || 'Admin',
            created_at: nowIso_(),
            student_name: student.nama,
            student_nisn: student.nisn,
            student_nipd: student.nipd,
            student_kelas: student.kelas,
            student_jurusan: student.jurusan,
          }
        : null;

      return jsonResp_(201, {
        count: processedMonths.length,
        months: processedMonths,
        total_amount: totalNominal,
        receipt_payment: receiptPayment,
      });
    }

    m = path.match(/^\/api\/payments\/(\d+)\/pay$/);
    if (m && upperMethod === 'POST') {
      const id = Number(m[1]);
      const allPayments = readTable_(ss, 'payments');
      const existing = allPayments.find(function (p) { return Number(p.id) === id; });
      if (!existing) return jsonResp_(404, { error: 'Data tagihan tidak ditemukan.' });
      if (existing.status === 'LUNAS') return jsonResp_(400, { error: 'Tagihan ini sudah lunas.' });

      const paymentMethod = String(body.payment_method || 'Tunai').trim();
      const paidAt = String(body.paid_at || todayDate_());
      const notes = String(body.notes || '').trim();
      const receiptNo = generateReceiptNo_(allPayments);

      const updated = updateRowById_(ss, 'payments', id, {
        receipt_no: receiptNo,
        paid_amount: existing.amount,
        payment_method: paymentMethod,
        status: 'LUNAS',
        paid_at: paidAt,
        notes: notes ? notes : existing.notes,
        created_by: authUser.username || 'Admin',
      });
      const students = readTable_(ss, 'students');
      const studentMap = {};
      students.forEach(function (s) { studentMap[String(s.id)] = s; });
      return jsonResp_(200, enrichPayment_(updated, studentMap));
    }

    m = path.match(/^\/api\/payments\/(\d+)$/);
    if (m && upperMethod === 'DELETE') {
      const id = Number(m[1]);
      deleteRowsWhere_(ss, 'payments', function (p) { return Number(p.id) === id; });
      return jsonResp_(200, { ok: true });
    }

    // TEACHERS
    if (upperMethod === 'GET' && path === '/api/teachers') {
      const chunkMap = loadChunkMap_(ss);
      const q = String(query.q || '').trim().toLowerCase();
      const status = String(query.status || '').trim();
      const rows = readTable_(ss, 'teachers', chunkMap)
        .filter(function (t) {
          if (q) {
            const haystack = [
              t.nama,
              t.niy,
              t.kode_guru,
              t.nik,
              t.bidang_keahlian,
              t.jabatan,
              t.riwayat_pendidikan,
            ]
              .join(' ')
              .toLowerCase();
            if (haystack.indexOf(q) < 0) return false;
          }
          if (status && t.status_guru !== status) return false;
          return true;
        })
        .sort(function (a, b) { return Number(b.id) - Number(a.id); })
        .map(parseTeacherRow_);
      return jsonResp_(200, rows);
    }

    if (upperMethod === 'POST' && path === '/api/teachers') {
      const niy = String(body.niy || '').trim();
      const nama = String(body.nama || '').trim();
      if (!niy || !nama) return jsonResp_(400, { error: 'NIY dan Nama Guru wajib diisi.' });
      const existing = readTable_(ss, 'teachers');
      if (existing.some(function (t) { return String(t.niy) === niy; })) {
        return jsonResp_(409, { error: 'NIY ' + niy + ' sudah terdaftar.' });
      }
      const created = insertRow_(ss, 'teachers', {
        niy: niy,
        kode_guru: String(body.kode_guru || '').trim(),
        nik: String(body.nik || '').trim(),
        nama: nama,
        tempat_lahir: String(body.tempat_lahir || '').trim(),
        tanggal_lahir: String(body.tanggal_lahir || '').trim(),
        jabatan: JSON.stringify(parseStringList_(body.jabatan)),
        riwayat_pendidikan: JSON.stringify(parseStringList_(body.riwayat_pendidikan)),
        bidang_keahlian: String(body.bidang_keahlian || '').trim(),
        no_telepon: String(body.no_telepon || '').trim(),
        status_guru: String(body.status_guru || 'Aktif').trim(),
        foto: String(body.foto || ''),
      });
      return jsonResp_(201, parseTeacherRow_(created));
    }

    m = path.match(/^\/api\/teachers\/(\d+)$/);
    if (m) {
      const id = Number(m[1]);
      if (upperMethod === 'PUT') {
        const niy = String(body.niy || '').trim();
        const existing = readTable_(ss, 'teachers');
        if (existing.some(function (t) { return Number(t.id) !== id && String(t.niy) === niy; })) {
          return jsonResp_(409, { error: 'NIY sudah digunakan guru lain.' });
        }
        const updated = updateRowById_(ss, 'teachers', id, {
          niy: niy,
          kode_guru: String(body.kode_guru || '').trim(),
          nik: String(body.nik || '').trim(),
          nama: String(body.nama || '').trim(),
          tempat_lahir: String(body.tempat_lahir || '').trim(),
          tanggal_lahir: String(body.tanggal_lahir || '').trim(),
          jabatan: JSON.stringify(parseStringList_(body.jabatan)),
          riwayat_pendidikan: JSON.stringify(parseStringList_(body.riwayat_pendidikan)),
          bidang_keahlian: String(body.bidang_keahlian || '').trim(),
          no_telepon: String(body.no_telepon || '').trim(),
          status_guru: String(body.status_guru || 'Aktif').trim(),
          foto: String(body.foto || ''),
        });
        if (!updated) return jsonResp_(404, { error: 'Data guru tidak ditemukan.' });
        return jsonResp_(200, parseTeacherRow_(updated));
      }
      if (upperMethod === 'DELETE') {
        deleteRowsWhere_(ss, 'teachers', function (t) { return Number(t.id) === id; });
        return jsonResp_(200, { ok: true });
      }
    }

    // LETTERS
    if (upperMethod === 'GET' && path === '/api/letters') {
      const chunkMap = loadChunkMap_(ss);
      const q = String(query.q || '').trim().toLowerCase();
      const rows = readTable_(ss, 'letters', chunkMap)
        .filter(function (l) {
          if (!q) return true;
          return [l.nomor_surat, l.perihal, l.tujuan, l.jenis_surat].join(' ').toLowerCase().indexOf(q) >= 0;
        })
        .sort(function (a, b) { return Number(b.id) - Number(a.id); })
        .map(parseLetterRow_);
      return jsonResp_(200, rows);
    }

    if (upperMethod === 'POST' && path === '/api/letters') {
      const nomor_surat = String(body.nomor_surat || '').trim();
      const jenis_surat = String(body.jenis_surat || '').trim();
      const perihal = String(body.perihal || '').trim();
      const tujuan = String(body.tujuan || '').trim();
      const tempat_surat = String(body.tempat_surat || 'Sri Agung').trim() || 'Sri Agung';
      const tanggal_surat = String(body.tanggal_surat || todayDate_()).trim();
      const lampiran = String(body.lampiran || '-').trim();
      const isi_surat = String(body.isi_surat || '').trim();
      const penandatangan = String(body.penandatangan || '').trim();
      const jabatan_penandatangan = String(body.jabatan_penandatangan || 'Kepala SMK YABOS').trim();
      const niy_penandatangan = String(body.niy_penandatangan || '').trim();
      const signersJson = JSON.stringify(parseJsonArray_(body.signers));

      if (!nomor_surat || !perihal || !tujuan || !isi_surat) {
        return jsonResp_(400, { error: 'Nomor surat, perihal, tujuan, dan isi surat wajib diisi.' });
      }

      const existing = readTable_(ss, 'letters');
      if (existing.some(function (l) { return String(l.nomor_surat) === nomor_surat; })) {
        return jsonResp_(409, { error: 'Nomor surat ' + nomor_surat + ' sudah pernah dibuat.' });
      }

      const created = insertRow_(ss, 'letters', {
        nomor_surat: nomor_surat,
        jenis_surat: jenis_surat || 'Surat Resmi',
        perihal: perihal,
        tujuan: tujuan,
        tempat_surat: tempat_surat,
        tanggal_surat: tanggal_surat,
        lampiran: lampiran,
        isi_surat: isi_surat,
        penandatangan: penandatangan,
        jabatan_penandatangan: jabatan_penandatangan,
        niy_penandatangan: niy_penandatangan,
        signers: signersJson,
        status: 'Terkirim',
        created_by: authUser.username || 'Admin',
      });

      const mailLogs = readTable_(ss, 'mail_logs');
      insertRow_(ss, 'mail_logs', {
        type: 'KELUAR',
        no_agenda: nextAgendaNo_(mailLogs, 'KELUAR'),
        nomor_surat: nomor_surat,
        tanggal_surat: tanggal_surat,
        tanggal_catat: todayDate_(),
        pengirim_atau_tujuan: tujuan,
        perihal: perihal,
        sifat: 'Penting',
        keterangan: 'Tercatat otomatis dari Surat Menyurat (' + (jenis_surat || 'Surat Resmi') + ')',
        source_letter_id: created.id,
        lampiran_file: '',
      });

      return jsonResp_(201, parseLetterRow_(created));
    }

    m = path.match(/^\/api\/letters\/(\d+)$/);
    if (m && upperMethod === 'DELETE') {
      const id = Number(m[1]);
      deleteRowsWhere_(ss, 'mail_logs', function (ml) { return Number(ml.source_letter_id) === id; });
      deleteRowsWhere_(ss, 'letters', function (l) { return Number(l.id) === id; });
      return jsonResp_(200, { ok: true });
    }

    // LETTER TEMPLATES
    if (upperMethod === 'GET' && path === '/api/letter-templates') {
      const chunkMap = loadChunkMap_(ss);
      const rows = readTable_(ss, 'letter_templates', chunkMap)
        .sort(function (a, b) { return Number(a.id) - Number(b.id); })
        .map(parseTemplateRow_);
      return jsonResp_(200, rows);
    }

    if (upperMethod === 'POST' && path === '/api/letter-templates') {
      const name = String(body.name || '').trim();
      const default_perihal = String(body.default_perihal || '').trim();
      const default_tujuan = String(body.default_tujuan || '').trim();
      const default_tempat = String(body.default_tempat || 'Sri Agung').trim() || 'Sri Agung';
      const default_lampiran = String(body.default_lampiran || '-').trim() || '-';
      const default_isi = String(body.default_isi || '').trim();
      const default_signers = JSON.stringify(parseJsonArray_(body.default_signers));

      if (!name || !default_isi) {
        return jsonResp_(400, { error: 'Nama jenis/konsep surat dan isi konsep surat wajib diisi.' });
      }
      const existing = readTable_(ss, 'letter_templates');
      if (existing.some(function (t) { return String(t.name) === name; })) {
        return jsonResp_(409, { error: 'Konsep jenis surat "' + name + '" sudah ada.' });
      }
      const created = insertRow_(ss, 'letter_templates', {
        name: name,
        default_perihal: default_perihal,
        default_tujuan: default_tujuan,
        default_tempat: default_tempat,
        default_lampiran: default_lampiran,
        default_isi: default_isi,
        default_signers: default_signers,
      });
      return jsonResp_(201, parseTemplateRow_(created));
    }

    m = path.match(/^\/api\/letter-templates\/(\d+)$/);
    if (m && upperMethod === 'DELETE') {
      const id = Number(m[1]);
      deleteRowsWhere_(ss, 'letter_templates', function (t) { return Number(t.id) === id; });
      return jsonResp_(200, { ok: true });
    }

    // MAIL LOGS
    if (upperMethod === 'GET' && path === '/api/mail-logs') {
      const chunkMap = loadChunkMap_(ss);
      const type = String(query.type || '').trim();
      const q = String(query.q || '').trim().toLowerCase();
      const rows = readTable_(ss, 'mail_logs', chunkMap)
        .filter(function (ml) {
          if ((type === 'MASUK' || type === 'KELUAR') && ml.type !== type) return false;
          if (q) {
            const hay = [ml.nomor_surat, ml.no_agenda, ml.pengirim_atau_tujuan, ml.perihal].join(' ').toLowerCase();
            if (hay.indexOf(q) < 0) return false;
          }
          return true;
        })
        .sort(function (a, b) { return Number(b.id) - Number(a.id); })
        .map(stripInternal_);
      return jsonResp_(200, rows);
    }

    if (upperMethod === 'POST' && path === '/api/mail-logs') {
      const type = body.type === 'KELUAR' ? 'KELUAR' : 'MASUK';
      const nomor_surat = String(body.nomor_surat || '').trim();
      const tanggal_surat = String(body.tanggal_surat || '').trim();
      const tanggal_catat = String(body.tanggal_catat || todayDate_()).trim();
      const pengirim_atau_tujuan = String(body.pengirim_atau_tujuan || '').trim();
      const perihal = String(body.perihal || '').trim();
      const sifat = ['Biasa', 'Penting', 'Segera'].indexOf(body.sifat) >= 0 ? body.sifat : 'Biasa';
      const keterangan = String(body.keterangan || '').trim();
      const lampiran_file = String(body.lampiran_file || '');
      const existingLogs = readTable_(ss, 'mail_logs');
      const no_agenda = String(body.no_agenda || '').trim() || nextAgendaNo_(existingLogs, type);

      if (!nomor_surat || !pengirim_atau_tujuan || !perihal) {
        return jsonResp_(400, { error: 'Nomor surat, pengirim/tujuan, dan perihal wajib diisi.' });
      }

      const created = insertRow_(ss, 'mail_logs', {
        type: type,
        no_agenda: no_agenda,
        nomor_surat: nomor_surat,
        tanggal_surat: tanggal_surat || tanggal_catat,
        tanggal_catat: tanggal_catat,
        pengirim_atau_tujuan: pengirim_atau_tujuan,
        perihal: perihal,
        sifat: sifat,
        keterangan: keterangan,
        source_letter_id: null,
        lampiran_file: lampiran_file,
      });
      return jsonResp_(201, stripInternal_(created));
    }

    m = path.match(/^\/api\/mail-logs\/(\d+)$/);
    if (m && upperMethod === 'DELETE') {
      const id = Number(m[1]);
      deleteRowsWhere_(ss, 'mail_logs', function (ml) { return Number(ml.id) === id; });
      return jsonResp_(200, { ok: true });
    }

    // SCHOOL SETTINGS
    if (upperMethod === 'PUT' && path === '/api/school-settings') {
      const updated = updateRowById_(ss, 'school_settings', 1, {
        yayasan_name: String(body.yayasan_name || '').trim(),
        school_name: String(body.school_name || '').trim(),
        address: String(body.address || '').trim(),
        email: String(body.email || '').trim(),
        npsn: String(body.npsn || '').trim(),
        website: String(body.website || '').trim(),
        phone: String(body.phone || '').trim(),
        headmaster_name: String(body.headmaster_name || '').trim(),
        headmaster_niy: String(body.headmaster_niy || '').trim(),
        treasurer_name: String(body.treasurer_name || '').trim(),
        treasurer_niy: String(body.treasurer_niy || '').trim(),
        logo_url: String(body.logo_url || ''),
        headmaster_signature_url: String(body.headmaster_signature_url || ''),
        treasurer_signature_url: String(body.treasurer_signature_url || ''),
        stamp_url: String(body.stamp_url || ''),
        extra_signers: JSON.stringify(parseJsonArray_(body.extra_signers)),
        updated_at: nowIso_(),
      });
      return jsonResp_(200, parseSchoolSettingsRow_(updated));
    }

    // USERS (ACCOUNT MANAGEMENT)
    if (upperMethod === 'GET' && path === '/api/users') {
      if (authUser.role !== 'Administrator') {
        return jsonResp_(403, { error: 'Menu manajemen akun hanya dapat diakses oleh Administrator.' });
      }
      const chunkMap = loadChunkMap_(ss);
      const rows = readTable_(ss, 'users', chunkMap)
        .sort(function (a, b) { return Number(a.id) - Number(b.id); })
        .map(sanitizeUser_);
      return jsonResp_(200, rows);
    }

    if (upperMethod === 'POST' && path === '/api/users') {
      if (authUser.role !== 'Administrator') {
        return jsonResp_(403, { error: 'Hanya Administrator yang dapat menambah akun.' });
      }
      const username = String(body.username || '').trim();
      const password = String(body.password || '');
      const full_name = String(body.full_name || '').trim();
      const role = String(body.role || 'Tata Usaha').trim();
      const status = body.status === 'Nonaktif' ? 'Nonaktif' : 'Aktif';
      const photo = String(body.photo || '');
      if (username.length < 3 || !full_name || password.length < 6) {
        return jsonResp_(400, { error: 'ID Pengguna minimal 3 karakter, Nama wajib diisi, dan Kata Sandi minimal 6 karakter.' });
      }
      const existing = readTable_(ss, 'users');
      if (existing.some(function (u) { return String(u.username) === username; })) {
        return jsonResp_(409, { error: 'ID Pengguna "' + username + '" sudah digunakan.' });
      }
      const created = insertRow_(ss, 'users', {
        username: username,
        password_hash: hashPassword_(password),
        full_name: full_name,
        role: role,
        status: status,
        photo: photo,
      });
      return jsonResp_(201, sanitizeUser_(created));
    }

    m = path.match(/^\/api\/users\/(\d+)$/);
    if (m) {
      const id = Number(m[1]);
      if (upperMethod === 'PUT') {
        const isSelf = Number(authUser.userId) === id;
        if (authUser.role !== 'Administrator' && !isSelf) {
          return jsonResp_(403, { error: 'Akses ditolak.' });
        }
        const users = readTable_(ss, 'users');
        const ex = users.find(function (u) { return Number(u.id) === id; });
        if (!ex) return jsonResp_(404, { error: 'Akun tidak ditemukan.' });

        const full_name = String(body.full_name || '').trim();
        if (!full_name) return jsonResp_(400, { error: 'Nama lengkap wajib diisi.' });
        const newPassword = String(body.password || '');
        if (newPassword && newPassword.length < 6) {
          return jsonResp_(400, { error: 'Kata sandi baru minimal 6 karakter.' });
        }
        const patch = {
          full_name: full_name,
          role: authUser.role === 'Administrator' ? String(body.role || ex.role).trim() : ex.role,
          status: authUser.role === 'Administrator' ? (body.status === 'Nonaktif' ? 'Nonaktif' : 'Aktif') : ex.status,
        };
        if (newPassword) patch.password_hash = hashPassword_(newPassword);
        if (body.photo !== undefined) patch.photo = String(body.photo);

        const updated = updateRowById_(ss, 'users', id, patch);
        return jsonResp_(200, sanitizeUser_(updated));
      }

      if (upperMethod === 'DELETE') {
        if (authUser.role !== 'Administrator') {
          return jsonResp_(403, { error: 'Hanya Administrator yang dapat menghapus akun.' });
        }
        if (id === Number(authUser.userId)) {
          return jsonResp_(400, { error: 'Tidak dapat menghapus akun yang sedang aktif digunakan.' });
        }
        deleteRowsWhere_(ss, 'users', function (u) { return Number(u.id) === id; });
        return jsonResp_(200, { ok: true });
      }
    }

    return jsonResp_(404, { error: 'Endpoint tidak ditemukan: ' + upperMethod + ' ' + path });
  } catch (err) {
    return jsonResp_(500, { error: err && err.message ? err.message : 'Kesalahan internal Google Apps Script.' });
  } finally {
    if (lock) {
      lock.releaseLock();
    }
  }
}
