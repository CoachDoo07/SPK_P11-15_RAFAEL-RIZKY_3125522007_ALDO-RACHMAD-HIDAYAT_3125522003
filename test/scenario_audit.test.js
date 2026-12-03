process.env.DB_PATH = ':memory:';
process.env.NODE_ENV = 'test';

const assert = require('assert');
const http = require('http');
const db = require('../src/config/database');
const { seedDatabase, resetMatrixToDefault } = require('../src/config/seed');
seedDatabase(true);

const app = require('../src/app');
const SawService = require('../src/services/sawService');
const ScenarioService = require('../src/services/scenarioService');
const { SawValidationError, VERSI_MESIN } = require('../src/services/saw');

/**
 * Helper HTTP client dengan cookie jar terisolasi per aktor (anonim, viewer, admin)
 */
function createHttpClient(port) {
  const cookies = new Map();

  function parseSetCookies(headerVal) {
    if (!headerVal) return;
    const list = Array.isArray(headerVal) ? headerVal : [headerVal];
    for (const raw of list) {
      const pair = raw.split(';')[0];
      const eqIdx = pair.indexOf('=');
      if (eqIdx > 0) {
        cookies.set(pair.slice(0, eqIdx).trim(), pair.slice(eqIdx + 1).trim());
      }
    }
  }

  function request(path, options = {}) {
    return new Promise((resolve, reject) => {
      const headers = { ...(options.headers || {}) };
      if (cookies.size > 0) {
        headers.Cookie = Array.from(cookies.entries()).map(([k, v]) => `${k}=${v}`).join('; ');
      }
      const req = http.request(`http://127.0.0.1:${port}${path}`, { ...options, headers }, (res) => {
        let data = '';
        parseSetCookies(res.headers['set-cookie']);
        res.on('data', chunk => { data += chunk; });
        res.on('end', () => resolve({ statusCode: res.statusCode, headers: res.headers, body: data }));
      });
      req.on('error', reject);
      if (options.body) req.write(options.body);
      req.end();
    });
  }

  async function getCsrfToken(fromPath = '/rekomendasi/baru') {
    const res = await request(fromPath);
    const match = res.body.match(/name="_csrf"\s+value="([a-f0-9]+)"/);
    if (!match) {
      throw new Error(`Token CSRF tidak ditemukan pada GET ${fromPath} (status ${res.statusCode})`);
    }
    return match[1];
  }

  async function postForm(path, formObj, csrfPath = '/rekomendasi/baru') {
    const token = formObj._csrf || await getCsrfToken(csrfPath);
    const payload = new URLSearchParams({ _csrf: token, ...formObj }).toString();
    return request(path, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Content-Length': Buffer.byteLength(payload)
      },
      body: payload
    });
  }

  async function login(username, password) {
    const token = await getCsrfToken('/login');
    const res = await postForm('/login', { _csrf: token, username, password }, '/login');
    assert.strictEqual(res.statusCode, 302, `Login ${username} gagal (status ${res.statusCode})`);
    assert.ok(res.headers.location !== '/login', `Login ${username} ditolak kembali ke /login`);
    return res;
  }

  return { request, getCsrfToken, postForm, login };
}

async function runTests() {
  console.log('=== MEMULAI PENGUJIAN SKENARIO, IMUTABILITAS RUN, RBAC, SOFT DELETE, & AUDITLOG ===\n');

  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const port = server.address().port;

  try {
    const anonClient = createHttpClient(port);
    const viewerClient = createHttpClient(port);
    const adminClient = createHttpClient(port);

    await viewerClient.login('viewer', 'viewer123');
    await adminClient.login('admin', 'admin123');

    // -------------------------------------------------------------
    // 1. [TC-04] Run lama tetap utuh setelah bobot skenario diubah (2 run, ID berbeda)
    // -------------------------------------------------------------
    console.log('1. [TC-04] Menguji imutabilitas run lama setelah bobot skenario diubah...');
    const scnC1 = db.prepare("SELECT * FROM scenarios WHERE code = 'SCN-C1'").get();
    const scnBaseBefore = ScenarioService.getById(db.prepare("SELECT id FROM scenarios WHERE code = 'SCN-DASAR'").get().id);
    assert.ok(scnC1, 'Skenario SCN-C1 harus tersedia dari seed');

    // Run 1 dengan SCN-C1 bobot awal (50 / 20 / 15 / 15) pada kasus pucat_kerdil / main_nursery_awal / optimal / optimal
    // (C1=50% memihak A3=SP-36 vs A2=NPK)
    const run1Res = await adminClient.postForm('/rekomendasi/hitung', {
      batch_code: 'TC04-RUN-01',
      variety: 'DxP Yangambi',
      leaf_condition: 'pucat_kerdil',
      growth_phase: 'main_nursery_awal',
      media_ph: 'optimal',
      media_moisture: 'optimal',
      scenario_id: String(scnC1.id)
    }, '/rekomendasi/baru');
    assert.strictEqual(run1Res.statusCode, 302);
    const runId1 = Number(run1Res.headers.location.split('/').pop());

    const row1Before = db.prepare('SELECT * FROM recommendations WHERE id = ?').get(runId1);
    const payload1Before = JSON.parse(row1Before.calculation_json);
    assert.strictEqual(row1Before.scenario_id, scnC1.id);
    assert.strictEqual(row1Before.engine_version, VERSI_MESIN);
    assert.strictEqual(row1Before.run_by, 'admin');
    assert.strictEqual(payload1Before.weights_used.C1, 0.50);

    // Admin ubah bobot SCN-C1 secara ekstrem ke C2 (Fase Bibit = 0.70, C1 = 0.10, C3 = 0.10, C4 = 0.10)
    const editScnRes = await adminClient.postForm(`/skenario/${scnC1.id}/bobot`, {
      w_C1: '0.10',
      w_C2: '0.70',
      w_C3: '0.10',
      w_C4: '0.10'
    }, '/skenario');
    assert.strictEqual(editScnRes.statusCode, 302);

    // Verifikasi skenario lain (SCN-DASAR) tidak ikut berubah
    const scnBaseAfter = ScenarioService.getById(scnBaseBefore.id);
    assert.deepStrictEqual(scnBaseAfter.weights, scnBaseBefore.weights);

    // Run 2 memakai kondisi bibit PERSIS SAMA dengan SCN-C1 yang bobotnya baru diubah
    const run2Res = await adminClient.postForm('/rekomendasi/hitung', {
      batch_code: 'TC04-RUN-02',
      variety: 'DxP Yangambi',
      leaf_condition: 'pucat_kerdil',
      growth_phase: 'main_nursery_awal',
      media_ph: 'optimal',
      media_moisture: 'optimal',
      scenario_id: String(scnC1.id)
    }, '/rekomendasi/baru');
    assert.strictEqual(run2Res.statusCode, 302);
    const runId2 = Number(run2Res.headers.location.split('/').pop());
    assert.notStrictEqual(runId1, runId2, 'Dua run harus menghasilkan ID berbeda');

    const row1After = db.prepare('SELECT * FROM recommendations WHERE id = ?').get(runId1);
    const row2 = db.prepare('SELECT * FROM recommendations WHERE id = ?').get(runId2);
    const payload1After = JSON.parse(row1After.calculation_json);
    const payload2 = JSON.parse(row2.calculation_json);

    // Run 1 tidak berubah (masih C1 = 0.50 dan pemenang awal), Run 2 memakai bobot baru (C2 = 0.70 -> A2 menang)
    assert.strictEqual(row1After.top_score, row1Before.top_score);
    assert.strictEqual(row1After.top_fertilizer_code, row1Before.top_fertilizer_code);
    assert.deepStrictEqual(payload1After.weights_used, payload1Before.weights_used);
    assert.strictEqual(payload2.weights_used.C2, 0.70);
    assert.strictEqual(row2.top_fertilizer_code, 'A2');

    // Run 1 tetap bisa dibuka via HTTP menampilkan bobot & skor lamanya
    const viewRun1 = await viewerClient.request(`/rekomendasi/hasil/${runId1}`);
    assert.strictEqual(viewRun1.statusCode, 200);
    assert.ok(viewRun1.body.includes('TC04-RUN-01'));
    assert.ok(viewRun1.body.includes('0.50'));
    console.log(`   ✓ Run lama #${runId1} utuh setelah bobot SCN-C1 diubah; run baru #${runId2} memakai bobot baru`);

    // -------------------------------------------------------------
    // 2. [TC-05] Penelusuran audit satu alternatif (?alt=A2 / ?alt=A3)
    // -------------------------------------------------------------
    console.log('\n2. [TC-05] Menguji rekonstruksi audit satu alternatif...');
    const traceRes = await viewerClient.request(`/rekomendasi/hasil/${runId1}?alt=A3`);
    assert.strictEqual(traceRes.statusCode, 200);
    assert.ok(traceRes.body.includes('Jejak Audit &amp; Metadata Eksekusi Run') || traceRes.body.includes('Jejak Audit & Metadata Eksekusi Run'));
    assert.ok(traceRes.body.includes('Pilih Alternatif untuk Diaudit:'));
    assert.ok(traceRes.body.includes('SP-36'));
    assert.ok(traceRes.body.includes(String(payload1After.scores_v.A3)));
    assert.ok(traceRes.body.includes(VERSI_MESIN));

    // Rekonstruksi matematis langsung dari snapshot calculation_json
    const snapA3Contribs = Object.values(payload1After.contributions_c.A3);
    const reconstructedScore = snapA3Contribs.reduce((s, v) => s + v, 0);
    assert.ok(Math.abs(reconstructedScore - payload1After.scores_v.A3) < 1e-12);
    for (const cCode of ['C1', 'C2', 'C3', 'C4']) {
      const expectedContrib = payload1After.normalized_r.A3[cCode] * payload1After.weights_used[cCode];
      assert.ok(Math.abs(expectedContrib - payload1After.contributions_c.A3[cCode]) < 1e-12);
    }
    console.log('   ✓ Snapshot audit A3 merekonstruksi nilai awal -> referensi -> r -> w -> kontribusi -> skor presisi penuh');

    // -------------------------------------------------------------
    // 3. [TC-08] Viewer & Anonim ditolak pada seluruh mutasi & tercatat di AuditLog
    // -------------------------------------------------------------
    console.log('\n3. [TC-08] Menguji RBAC viewer/anonim ditolak + AuditLog...');
    const sampleCellId = db.prepare('SELECT id, score FROM suitability_matrix LIMIT 1').get();
    const mutatingEndpoints = [
      { path: '/pengaturan/bobot', body: { w_C1: '0.25', w_C2: '0.25', w_C3: '0.25', w_C4: '0.25' } },
      { path: '/pengaturan/matriks', body: { id: String(sampleCellId.id), score: '1', rationale: 'Tamper' } },
      { path: '/pengaturan/reset', body: {} },
      { path: '/skenario/buat', body: { name: 'Ilegal Viewer', w_C1: '0.25', w_C2: '0.25', w_C3: '0.25', w_C4: '0.25' } },
      { path: `/skenario/${scnC1.id}/bobot`, body: { w_C1: '0.25', w_C2: '0.25', w_C3: '0.25', w_C4: '0.25' } },
      { path: `/riwayat/hapus/${runId1}`, body: {} },
      { path: '/riwayat/kosongkan', body: {} }
    ];

    const auditCountBeforeRbac = db.prepare('SELECT COUNT(*) as cnt FROM audit_logs').get().cnt;

    // Anonim: GET /audit + semua mutasi POST -> redirect /login, tanpa ubah DB
    const anonAuditRes = await anonClient.request('/audit');
    assert.strictEqual(anonAuditRes.statusCode, 302);
    assert.strictEqual(anonAuditRes.headers.location, '/login');

    for (const ep of mutatingEndpoints) {
      const r = await anonClient.postForm(ep.path, ep.body, '/pengaturan');
      assert.strictEqual(r.statusCode, 302, `Anonim POST ${ep.path} harus redirect ke /login`);
      assert.strictEqual(r.headers.location, '/login');
    }

    // Viewer: GET /audit + semua mutasi POST -> HTTP 403, tanpa ubah DB
    const viewerAuditRes = await viewerClient.request('/audit');
    assert.strictEqual(viewerAuditRes.statusCode, 403);

    for (const ep of mutatingEndpoints) {
      const r = await viewerClient.postForm(ep.path, ep.body, '/pengaturan');
      assert.strictEqual(r.statusCode, 403, `Viewer POST ${ep.path} harus ditolak 403`);
      assert.ok(r.body.includes('Akses Ditolak') || r.body.includes('403'));
    }

    const auditCountAfterRbac = db.prepare('SELECT COUNT(*) as cnt FROM audit_logs').get().cnt;
    const expectedLogsAdded = 1 + mutatingEndpoints.length + 1 + mutatingEndpoints.length; // 16 entri
    assert.strictEqual(auditCountAfterRbac - auditCountBeforeRbac, expectedLogsAdded);

    const rejectedLogs = db.prepare(`
      SELECT * FROM audit_logs
      WHERE action = 'MUTASI_DITOLAK' AND status = 'DITOLAK'
      ORDER BY id DESC LIMIT ?
    `).all(expectedLogsAdded);
    assert.strictEqual(rejectedLogs.length, expectedLogsAdded);
    assert.ok(rejectedLogs.some(l => l.username === 'viewer' && l.role === 'viewer'));
    assert.ok(rejectedLogs.some(l => l.username === 'anonim' && l.role === 'publik'));

    // Pastikan tabel criteria, scenarios, suitability_matrix, dan recommendations tidak berubah
    const checkCellIntact = db.prepare('SELECT score FROM suitability_matrix WHERE id = ?').get(sampleCellId.id);
    assert.strictEqual(checkCellIntact.score, sampleCellId.score);
    assert.strictEqual(ScenarioService.getById(scnC1.id).weights.C2, 0.70);
    assert.strictEqual(db.prepare('SELECT COUNT(*) as cnt FROM scenarios WHERE name = ?').get('Ilegal Viewer').cnt, 0);

    // Admin berhak melihat halaman /audit
    const adminAuditPage = await adminClient.request('/audit');
    assert.strictEqual(adminAuditPage.statusCode, 200);
    assert.ok(adminAuditPage.body.includes('MUTASI_DITOLAK'));
    console.log(`   ✓ ${expectedLogsAdded} percobaan mutasi anonim/viewer ditolak tanpa mengubah DB dan tercatat di AuditLog`);

    // -------------------------------------------------------------
    // 4. Soft Delete (hapus satu & kosongkan semua) tidak menghapus fisik DB
    // -------------------------------------------------------------
    console.log('\n4. Menguji Soft Delete riwayat (tidak hapus fisik, tersaring dari daftar & CSV)...');
    const delOneRes = await adminClient.postForm(`/riwayat/hapus/${runId2}`, {}, '/riwayat');
    assert.strictEqual(delOneRes.statusCode, 302);

    const row2SoftDeleted = db.prepare('SELECT id, deleted_at, deleted_by, calculation_json FROM recommendations WHERE id = ?').get(runId2);
    assert.ok(row2SoftDeleted, 'Baris yang dihapus TIDAK boleh hilang secara fisik dari SQLite');
    assert.ok(row2SoftDeleted.deleted_at, 'deleted_at harus terisi');
    assert.strictEqual(row2SoftDeleted.deleted_by, 'admin');
    assert.ok(row2SoftDeleted.calculation_json.length > 20, 'Snapshot lama tetap utuh');

    const historyPage = await viewerClient.request('/riwayat');
    assert.strictEqual(historyPage.statusCode, 200);
    assert.ok(!historyPage.body.includes('TC04-RUN-02'), 'Run yang di-soft-delete harus tersaring dari /riwayat');
    assert.ok(historyPage.body.includes('TC04-RUN-01'), 'Run aktif lain harus tetap tampil');

    const csvRes = await viewerClient.request('/riwayat/export/csv');
    assert.strictEqual(csvRes.statusCode, 200);
    assert.ok(!csvRes.body.includes('TC04-RUN-02'), 'Run soft delete tidak boleh muncul di CSV');
    assert.ok(csvRes.body.includes('TC04-RUN-01'));

    // Kosongkan seluruh riwayat -> soft delete semua baris aktif
    const totalPhysicalBeforeClear = db.prepare('SELECT COUNT(*) as cnt FROM recommendations').get().cnt;
    const clearRes = await adminClient.postForm('/riwayat/kosongkan', {}, '/riwayat');
    assert.strictEqual(clearRes.statusCode, 302);

    const totalPhysicalAfterClear = db.prepare('SELECT COUNT(*) as cnt FROM recommendations').get().cnt;
    const totalActiveAfterClear = db.prepare('SELECT COUNT(*) as cnt FROM recommendations WHERE deleted_at IS NULL').get().cnt;
    assert.strictEqual(totalPhysicalAfterClear, totalPhysicalBeforeClear, 'Kosongkan riwayat tidak boleh menghapus baris fisik');
    assert.strictEqual(totalActiveAfterClear, 0);

    const softDeleteLogs = db.prepare("SELECT action FROM audit_logs WHERE action IN ('HAPUS_RIWAYAT', 'KOSONGKAN_RIWAYAT')").all();
    assert.strictEqual(softDeleteLogs.length, 2);
    console.log('   ✓ Soft delete (hapus 1 & kosongkan semua) mempertahankan baris fisik DB dan mencatat AuditLog');

    // -------------------------------------------------------------
    // 5. V01 dicek saat perhitungan (bukan hanya saat simpan bobot) & V04 via HTTP
    // -------------------------------------------------------------
    console.log('\n5. Menguji V01 pada saat perhitungan SAW & V04 pesan spesifik lewat HTTP...');
    assert.throws(() => {
      SawService.calculate(
        {
          leafCondition: 'menguning_merata',
          growthPhase: 'main_nursery_awal',
          mediaPh: 'optimal',
          mediaMoisture: 'optimal'
        },
        { weightsOverride: { C1: 0.30, C2: 0.25, C3: 0.20, C4: 0.20 } }
      );
    }, err => err instanceof SawValidationError && err.code === 'V01');

    // Simulasi bobot aktif DB menyimpang (jumlah = 0.95) -> SawService.calculate tanpa override wajib menolak V01
    db.prepare("UPDATE criteria SET weight = 0.30 WHERE code = 'C1'").run();
    try {
      assert.throws(() => {
        SawService.calculate({
          leafCondition: 'menguning_merata',
          growthPhase: 'main_nursery_awal',
          mediaPh: 'optimal',
          mediaMoisture: 'optimal'
        });
      }, err => err instanceof SawValidationError && err.code === 'V01');
    } finally {
      resetMatrixToDefault();
    }

    // Uji V04 via HTTP form POST: hapus 1 sel matriks (A3, C1, menguning_merata), pastikan flash menunjukkan 'A3-C1'
    const deletedCell = db.prepare(`
      SELECT * FROM suitability_matrix
      WHERE criteria_code = 'C1' AND subcriteria_code = 'menguning_merata' AND fertilizer_code = 'A3'
    `).get();
    db.prepare('DELETE FROM suitability_matrix WHERE id = ?').run(deletedCell.id);
    try {
      const v04Post = await adminClient.postForm('/rekomendasi/hitung', {
        batch_code: 'TC02-HTTP-V04',
        variety: 'DxP Unggul',
        leaf_condition: 'menguning_merata',
        growth_phase: 'main_nursery_awal',
        media_ph: 'optimal',
        media_moisture: 'optimal'
      }, '/rekomendasi/baru');
      assert.strictEqual(v04Post.statusCode, 302);
      assert.strictEqual(v04Post.headers.location, '/rekomendasi/baru');

      const formFlashPage = await adminClient.request('/rekomendasi/baru');
      assert.ok(formFlashPage.body.includes('V04:'), 'Flash harus menampilkan kode error domain V04');
      assert.ok(formFlashPage.body.includes('A3-C1'), 'Flash V04 harus menyebut pasangan sel kosong A3-C1');
    } finally {
      db.prepare(`
        INSERT INTO suitability_matrix (id, criteria_code, subcriteria_code, subcriteria_name, fertilizer_code, score, rationale)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(
        deletedCell.id,
        deletedCell.criteria_code,
        deletedCell.subcriteria_code,
        deletedCell.subcriteria_name,
        deletedCell.fertilizer_code,
        deletedCell.score,
        deletedCell.rationale
      );
    }
    console.log('   ✓ V01 terbukti dicek saat perhitungan & V04 lewat HTTP menampilkan pasangan sel kosong A3-C1');

    console.log('\n============================================================');
    console.log('🎉 SEMUA 5 KELOMPOK PENGUJIAN SKENARIO, RBAC, & AUDIT LULUS 100%!');
    console.log('============================================================');
  } finally {
    if (typeof server.closeAllConnections === 'function') {
      server.closeAllConnections();
    }
    await new Promise((resolve) => server.close(resolve));
  }
}

runTests().catch((err) => {
  console.error('❌ Pengujian scenario_audit gagal:', err);
  process.exit(1);
});
