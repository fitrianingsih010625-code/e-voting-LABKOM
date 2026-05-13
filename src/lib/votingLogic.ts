/**
 * Representasi Pengguna (Admin atau Pemilih)
 */
export enum UserRole {
  ADMIN = "admin",
  PEMILIH = "pemilih"
}

export interface UserAccount {
  username: string;
  password?: string; // Dalam implementasi nyata ini harus di-hash
  role: UserRole;
  fullName: string;
  poto?: string;
}

/**
 * Representasi seorang Pemilih
 */
export class Pemilih {
  id: string; // Sama dengan username
  nama: string;
  sudahMemilih: boolean;
  poto?: string;

  constructor(id: string, nama: string, poto?: string) {
    this.id = id;
    this.nama = nama;
    this.sudahMemilih = false;
    this.poto = poto;
  }
}

/**
 * Representasi seorang Kandidat
 */
export class Kandidat {
  id: string;
  nama: string;
  jumlahSuara: number;
  poto?: string;
  visi?: string;
  misi?: string;

  constructor(id: string, nama: string, poto?: string, visi?: string, misi?: string) {
    this.id = id;
    this.nama = nama;
    this.jumlahSuara = 0;
    this.poto = poto;
    this.visi = visi;
    this.misi = misi;
  }
}

/**
 * Interface untuk data yang disimpan
 */
interface StoredData {
  pemilihList: Array<{
    id: string;
    nama: string;
    sudahMemilih: boolean;
    poto?: string;
  }>;
  kandidatList: Array<{
    id: string;
    nama: string;
    jumlahSuara: number;
    poto?: string;
    visi?: string;
    misi?: string;
  }>;
  users: UserAccount[];
}

/**
 * Logic utama Sistem Voting
 */
export class VotingSystem {
  pemilihList: Pemilih[] = [];
  kandidatList: Kandidat[] = [];
  users: UserAccount[] = [];
  private isInitialized = false;
  private initPromise: Promise<void>;

  constructor() {
    this.initPromise = this.init();
  }

  /**
   * Menunggu inisialisasi selesai
   */
  async ready(): Promise<void> {
    await this.initPromise;
  }

  private normalizeImagePath(path?: string): string | undefined {
    if (!path) return undefined;
    if (path.startsWith('/')) {
      return `${import.meta.env.BASE_URL}${path.slice(1)}`;
    }
    return path;
  }

  private hasLocalStorage(): boolean {
    try {
      return typeof localStorage !== "undefined";
    } catch {
      return false;
    }
  }

  private async init(): Promise<void> {
    if (this.isInitialized) return;

    // Load dari localStorage terlebih dahulu (lebih cepat)
    if (this.hasLocalStorage()) {
      this.loadFromLocalStorage();
    }

    // Kemudian sync dengan server
    await this.loadFromServer();

    // Default admin if no users exist
    await this.ensureAdminExists();

    this.isInitialized = true;
  }

  private async ensureAdminExists(): Promise<void> {
    const adminUser = this.users.find(
      u => u.username === "admin" && u.role === UserRole.ADMIN
    );

    if (!adminUser) {
      this.users.push({
        username: "admin",
        password: "admin123",
        role: UserRole.ADMIN,
        fullName: "Administrator"
      });
      await this.save();
    }
  }

  private canSyncWithServer(): boolean {
    return typeof fetch !== 'undefined' && typeof window !== 'undefined';
  }

  private async save(): Promise<void> {
    const data: StoredData = {
      pemilihList: this.pemilihList.map(p => ({ ...p })),
      kandidatList: this.kandidatList.map(k => ({ ...k })),
      users: this.users.map(u => ({ ...u }))
    };

    // Simpan ke localStorage
    if (this.hasLocalStorage()) {
      try {
        localStorage.setItem('labkom_voting_data', JSON.stringify(data));
      } catch (e) {
        console.error("Gagal menyimpan ke localStorage:", e);
      }
    }

    if (!this.canSyncWithServer()) {
      return;
    }

    // Sinkronisasi ke server
    try {
      const response = await fetch('/api/voting-data', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      });

      if (!response.ok) {
        throw new Error(`Server responded with status: ${response.status}`);
      }
    } catch (e) {
      console.error("Gagal sinkronisasi ke server:", e);
      // Tetap lanjutkan meskipun gagal sync ke server
    }
  }

  private async loadFromServer(): Promise<void> {
    if (!this.canSyncWithServer()) {
      return;
    }

    try {
      const response = await fetch('/api/voting-data');
      if (!response.ok) {
        throw new Error(`Server responded with status: ${response.status}`);
      }

      const parsed: StoredData = await response.json();
      if (parsed.users && parsed.users.length > 0) {
        this.updateStateFromParsed(parsed);
      }
    } catch (e) {
      console.error("Gagal memuat dari server:", e);
      // Fallback ke localStorage sudah dilakukan di init()
    }
  }

  private updateStateFromParsed(parsed: StoredData): void {
    // Update pemilihList
    if (Array.isArray(parsed.pemilihList)) {
      this.pemilihList = parsed.pemilihList.map(p => {
        const pemilih = new Pemilih(p.id, p.nama, this.normalizeImagePath(p.poto));
        pemilih.sudahMemilih = p.sudahMemilih;
        return pemilih;
      });
    }

    // Update kandidatList
    if (Array.isArray(parsed.kandidatList)) {
      this.kandidatList = parsed.kandidatList.map(k => {
        const kandidat = new Kandidat(
          k.id,
          k.nama,
          this.normalizeImagePath(k.poto),
          k.visi,
          k.misi
        );
        kandidat.jumlahSuara = k.jumlahSuara;
        return kandidat;
      });
    }

    // Update users
    if (Array.isArray(parsed.users)) {
      this.users = parsed.users;
    }
  }

  private loadFromLocalStorage(): void {
    if (!this.hasLocalStorage()) return;

    try {
      const data = localStorage.getItem('labkom_voting_data');
      if (data) {
        const parsed = JSON.parse(data) as StoredData;
        if (parsed && typeof parsed === 'object') {
          this.updateStateFromParsed(parsed);
        }
      }
    } catch (e) {
      console.error("Gagal memuat data dari localStorage:", e);
    }
  }

  /**
   * Reload data dari server/storage
   */
  async reload(): Promise<void> {
    await this.loadFromServer();
  }

  /**
   * Registrasi pemilih baru
   */
  async register(
    username: string,
    password: string,
    fullName: string,
    poto?: string
  ): Promise<void> {
    // Validasi input
    if (!username || !password || !fullName) {
      throw new Error("Username, password, dan nama lengkap harus diisi.");
    }

    if (password.length < 6) {
      throw new Error("Password minimal harus 6 karakter.");
    }

    if (this.users.find(u => u.username === username)) {
      throw new Error(`Username ${username} sudah terdaftar.`);
    }

    // Tambah ke daftar user
    this.users.push({
      username,
      password,
      fullName,
      role: UserRole.PEMILIH,
      poto
    });

    // Tambah ke daftar pemilih otomatis
    await this.tambahPemilih(username, fullName, poto);
    await this.save();
  }

  /**
   * Login pengguna
   */
  login(username: string, password: string): UserAccount {
    if (!username || !password) {
      throw new Error("Username dan password harus diisi.");
    }

    const user = this.users.find(
      u => u.username === username && u.password === password
    );

    if (!user) {
      throw new Error("Username atau password salah.");
    }

    return user;
  }

  /**
   * Tambah pemilih baru
   */
  async tambahPemilih(id: string, nama: string, poto?: string): Promise<void> {
    if (!id || !nama) {
      throw new Error("ID dan nama pemilih harus diisi.");
    }

    if (this.pemilihList.find(p => p.id === id)) {
      throw new Error(`Pemilih dengan ID ${id} sudah ada.`);
    }

    this.pemilihList.push(new Pemilih(id, nama, poto));
    await this.save();
  }

  /**
   * Tambah kandidat baru
   */
  async tambahKandidat(
    id: string,
    nama: string,
    poto?: string,
    visi?: string,
    misi?: string
  ): Promise<void> {
    if (!id || !nama) {
      throw new Error("ID dan nama kandidat harus diisi.");
    }

    if (this.kandidatList.find(k => k.id === id)) {
      throw new Error(`Kandidat dengan ID ${id} sudah ada.`);
    }

    this.kandidatList.push(new Kandidat(id, nama, poto, visi, misi));
    await this.save();
  }

  /**
   * Hapus pemilih
   */
  async hapusPemilih(id: string): Promise<void> {
    const index = this.pemilihList.findIndex(p => p.id === id);
    if (index === -1) {
      throw new Error("Pemilih tidak ditemukan.");
    }

    this.pemilihList.splice(index, 1);

    // Hapus juga dari daftar users jika ada
    const userIndex = this.users.findIndex(u => u.username === id);
    if (userIndex !== -1) {
      this.users.splice(userIndex, 1);
    }

    await this.save();
  }

  /**
   * Hapus kandidat
   */
  async hapusKandidat(id: string): Promise<void> {
    const index = this.kandidatList.findIndex(k => k.id === id);
    if (index === -1) {
      throw new Error("Kandidat tidak ditemukan.");
    }

    this.kandidatList.splice(index, 1);
    await this.save();
  }

  /**
   * Edit data pemilih
   */
  async editPemilih(id: string, nama: string, poto?: string): Promise<void> {
    if (!nama) {
      throw new Error("Nama pemilih harus diisi.");
    }

    const pemilih = this.pemilihList.find(p => p.id === id);
    if (!pemilih) {
      throw new Error("Pemilih tidak ditemukan.");
    }

    pemilih.nama = nama;
    if (poto !== undefined) {
      pemilih.poto = poto;
    }

    // Update juga di users
    const user = this.users.find(u => u.username === id);
    if (user) {
      user.fullName = nama;
      if (poto !== undefined) {
        user.poto = poto;
      }
    }

    await this.save();
  }

  /**
   * Edit data kandidat
   */
  async editKandidat(
    id: string,
    nama: string,
    poto?: string,
    visi?: string,
    misi?: string
  ): Promise<void> {
    if (!nama) {
      throw new Error("Nama kandidat harus diisi.");
    }

    const kandidat = this.kandidatList.find(k => k.id === id);
    if (!kandidat) {
      throw new Error("Kandidat tidak ditemukan.");
    }

    kandidat.nama = nama;
    if (poto !== undefined) kandidat.poto = poto;
    if (visi !== undefined) kandidat.visi = visi;
    if (misi !== undefined) kandidat.misi = misi;

    await this.save();
  }

  /**
   * Reset semua data (kecuali admin)
   */
  async reset(): Promise<void> {
    this.pemilihList = [];
    this.kandidatList = [];
    this.users = this.users.filter(u => u.role === UserRole.ADMIN);
    await this.save();
  }

  /**
   * Fungsi Voting
   */
  async berikanSuara(pemilihId: string, kandidatId: string): Promise<void> {
    if (!pemilihId || !kandidatId) {
      throw new Error("ID pemilih dan ID kandidat harus diisi.");
    }

    const pemilih = this.pemilihList.find(p => p.id === pemilihId);
    const kandidat = this.kandidatList.find(k => k.id === kandidatId);

    if (!pemilih) {
      throw new Error("Pemilih tidak ditemukan. Pastikan Anda terdaftar.");
    }

    if (!kandidat) {
      throw new Error("Kandidat tidak ditemukan.");
    }

    if (pemilih.sudahMemilih) {
      throw new Error("Anda sudah menggunakan hak suara.");
    }

    kandidat.jumlahSuara += 1;
    pemilih.sudahMemilih = true;
    await this.save();
  }

  /**
   * Fungsi Hitung Hasil
   */
  hitungHasil(): { id: string; nama: string; suara: number; poto?: string }[] {
    return this.kandidatList
      .map(k => ({
        id: k.id,
        nama: k.nama,
        suara: k.jumlahSuara,
        poto: k.poto
      }))
      .sort((a, b) => b.suara - a.suara);
  }

  /**
   * Mendapatkan data pemilih berdasarkan ID
   */
  getPemilih(id: string): Pemilih | undefined {
    return this.pemilihList.find(p => p.id === id);
  }

  /**
   * Mendapatkan data kandidat berdasarkan ID
   */
  getKandidat(id: string): Kandidat | undefined {
    return this.kandidatList.find(k => k.id === id);
  }

  /**
   * Mengecek apakah pemilih sudah memberikan suara
   */
  sudahMemilih(pemilihId: string): boolean {
    const pemilih = this.getPemilih(pemilihId);
    return pemilih ? pemilih.sudahMemilih : false;
  }
}