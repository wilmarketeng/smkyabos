export type JurusanOption =
  | 'Agribisnis Tanaman Pangan dan Hortikultura (ATPH)'
  | 'Teknik Sepeda Motor (TSM)';

export type StatusSiswa = 'AKTIF' | 'LULUS/ALUMNI' | 'MUTASI' | 'KELUAR';

export type PaymentCategory =
  | 'Iuran Bulanan'
  | 'Ujian Kompetensi Keahlian (UKK)'
  | 'ANBK/TKA'
  | 'Praktek Kerja Lapangan (PKL)'
  | 'Ujian Akhir Sekolah (UAS)'
  | 'Perpisahan';

export type UserRole = 'Administrator' | 'Kepala Sekolah' | 'Tata Usaha' | 'Bendahara';

export interface UserAccount {
  id: number;
  username: string;
  full_name: string;
  role: UserRole;
  status: 'Aktif' | 'Nonaktif';
  photo: string;
  created_at: string;
}

export interface DokumenPendaftaran {
  ijazah_smp: boolean;
  kartu_keluarga: boolean;
  ktp_ortu: boolean;
  akta_kelahiran: boolean;
  formulir: boolean;
}

export const DOKUMEN_LABELS: { key: keyof DokumenPendaftaran; label: string }[] = [
  { key: 'ijazah_smp', label: 'Ijazah SMP / MTs' },
  { key: 'kartu_keluarga', label: 'Kartu Keluarga (KK)' },
  { key: 'ktp_ortu', label: 'KTP Ayah & Ibu' },
  { key: 'akta_kelahiran', label: 'Akta Kelahiran' },
  { key: 'formulir', label: 'Formulir Pendaftaran' },
];

export const DEFAULT_DOKUMEN: DokumenPendaftaran = {
  ijazah_smp: false,
  kartu_keluarga: false,
  ktp_ortu: false,
  akta_kelahiran: false,
  formulir: false,
};

export interface Student {
  id: number;
  nisn: string;
  nipd: string;
  nama: string;
  jurusan: JurusanOption;
  kelas: string;
  tempat_lahir: string;
  tanggal_lahir: string;
  alamat: string;
  nama_ayah: string;
  nama_ibu: string;
  no_telepon: string;
  asal_sekolah: string;
  tahun_masuk: string;
  tahun_lulus: string;
  status_siswa: StatusSiswa;
  foto: string;
  dokumen_pendaftaran: DokumenPendaftaran;
  created_at: string;
  unpaid_count?: number;
  unpaid_total?: number;
}

export interface PaymentRecord {
  id: number;
  receipt_no: string;
  student_id: number;
  category: PaymentCategory;
  period_label: string;
  amount: number;
  paid_amount: number;
  payment_method: string;
  status: 'BELUM BAYAR' | 'LUNAS';
  paid_at: string;
  notes: string;
  created_by: string;
  created_at: string;
  student_name?: string;
  student_nisn?: string;
  student_nipd?: string;
  student_kelas?: string;
  student_jurusan?: string;
}

export interface Teacher {
  id: number;
  niy: string;
  kode_guru: string;
  nik: string;
  nama: string;
  tempat_lahir: string;
  tanggal_lahir: string;
  jabatan: string[];
  riwayat_pendidikan: string[];
  bidang_keahlian: string;
  no_telepon: string;
  status_guru: 'Aktif' | 'Keluar';
  foto: string;
  created_at: string;
}

export interface LetterSigner {
  id: string;
  jabatan: string;
  nama: string;
  niy: string;
  signature_url: string;
  use_stamp: boolean;
  position: 'left' | 'center' | 'right';
  row: 1 | 2;
}

export interface Letter {
  id: number;
  nomor_surat: string;
  jenis_surat: string;
  perihal: string;
  tujuan: string;
  tempat_surat: string;
  tanggal_surat: string;
  lampiran: string;
  isi_surat: string;
  penandatangan: string;
  jabatan_penandatangan: string;
  niy_penandatangan: string;
  signers: LetterSigner[];
  status: 'Terkirim' | 'Arsip';
  created_by: string;
  created_at: string;
}

export interface MailLog {
  id: number;
  type: 'MASUK' | 'KELUAR';
  no_agenda: string;
  nomor_surat: string;
  tanggal_surat: string;
  tanggal_catat: string;
  pengirim_atau_tujuan: string;
  perihal: string;
  sifat: 'Biasa' | 'Penting' | 'Segera';
  keterangan: string;
  source_letter_id: number | null;
  lampiran_file: string;
  created_at: string;
}

export interface LetterTemplate {
  id: number;
  name: string;
  default_perihal: string;
  default_tujuan: string;
  default_tempat: string;
  default_lampiran: string;
  default_isi: string;
  default_signers: LetterSigner[];
  created_at: string;
}

export interface ExtraSigner {
  id: string;
  name: string;
  jabatan: string;
  niy: string;
  signature_url: string;
}

export interface SchoolSettings {
  id: number;
  yayasan_name: string;
  school_name: string;
  address: string;
  email: string;
  npsn: string;
  website: string;
  phone: string;
  headmaster_name: string;
  headmaster_niy: string;
  treasurer_name: string;
  treasurer_niy: string;
  logo_url: string;
  headmaster_signature_url: string;
  treasurer_signature_url: string;
  stamp_url: string;
  extra_signers: ExtraSigner[];
  updated_at: string;
}

export interface Reminder {
  id: number;
  title: string;
  date_str: string;
  category: string;
  is_done: number;
  created_at: string;
}

export const JURUSAN_KELAS_MAP: Record<JurusanOption, string[]> = {
  'Agribisnis Tanaman Pangan dan Hortikultura (ATPH)': ['X ATPH', 'XI ATPH', 'XII ATPH'],
  'Teknik Sepeda Motor (TSM)': ['X TSM', 'XI TSM', 'XII TSM'],
};

export const PAYMENT_CATEGORIES: PaymentCategory[] = [
  'Iuran Bulanan',
  'Ujian Kompetensi Keahlian (UKK)',
  'ANBK/TKA',
  'Praktek Kerja Lapangan (PKL)',
  'Ujian Akhir Sekolah (UAS)',
  'Perpisahan',
];

export const DEFAULT_PAYMENT_AMOUNTS: Record<PaymentCategory, number> = {
  'Iuran Bulanan': 250000,
  'Ujian Kompetensi Keahlian (UKK)': 450000,
  'ANBK/TKA': 150000,
  'Praktek Kerja Lapangan (PKL)': 600000,
  'Ujian Akhir Sekolah (UAS)': 300000,
  'Perpisahan': 350000,
};
