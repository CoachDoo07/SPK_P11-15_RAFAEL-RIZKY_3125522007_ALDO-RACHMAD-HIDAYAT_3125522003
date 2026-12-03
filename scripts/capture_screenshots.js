process.env.DB_PATH = ':memory:';
process.env.NODE_ENV = 'test';

const fs = require('fs');
const path = require('path');
const os = require('os');
const http = require('http');
const { spawn } = require('child_process');

const db = require('../src/config/database');
const { seedDatabase } = require('../src/config/seed');
seedDatabase(true);

const SawService = require('../src/services/sawService');
const DosageService = require('../src/services/dosageService');
const ScenarioService = require('../src/services/scenarioService');
const AuditService = require('../src/services/auditService');
const { VERSI_MESIN } = require('../src/services/saw');

const PROJECT_SS_DIR = path.join(__dirname, '..', 'screenshots');
const ARTIFACT_DIR = process.env.ARTIFACT_DIR || '';

if (!fs.existsSync(PROJECT_SS_DIR)) {
  fs.mkdirSync(PROJECT_SS_DIR, { recursive: true });
}
if (ARTIFACT_DIR && !fs.existsSync(ARTIFACT_DIR)) {
  fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
}

// 1. Reset dan isi ulang 6 skenario demo terstruktur lengkap dengan snapshot & metadata P14
console.log('Menyiapkan data skenario demo di basis data :memory: ...');
db.prepare('DELETE FROM recommendations').run();

const defaultScenario = ScenarioService.getDefaultScenario();

const demoScenarios = [
  {
    batch_code: 'BS-2026-001',
    variety: 'DxP Yangambi 1',
    leaf_condition: 'menguning_merata',
    growth_phase: 'main_nursery_awal',
    media_ph: 'optimal',
    media_moisture: 'optimal'
  },
  {
    batch_code: 'BS-2026-002',
    variety: 'DxP Marihat B2',
    leaf_condition: 'normal',
    growth_phase: 'main_nursery_awal',
    media_ph: 'optimal',
    media_moisture: 'terlalu_basah'
  },
  {
    batch_code: 'BS-2026-003',
    variety: 'DxP Socfindo A3',
    leaf_condition: 'menguning_merata',
    growth_phase: 'main_nursery_awal',
    media_ph: 'optimal',
    media_moisture: 'rendah'
  },
  {
    batch_code: 'BS-2026-004',
    variety: 'DxP Dami Mas C1',
    leaf_condition: 'menguning_merata',
    growth_phase: 'main_nursery_awal',
    media_ph: 'asam',
    media_moisture: 'optimal'
  },
  {
    batch_code: 'BS-2026-005',
    variety: 'DxP PPKS 540',
    leaf_condition: 'normal',
    growth_phase: 'pre_nursery',
    media_ph: 'optimal',
    media_moisture: 'optimal'
  },
  {
    batch_code: 'BS-2026-006',
    variety: 'DxP Avros L2',
    leaf_condition: 'menguning_tepi',
    growth_phase: 'main_nursery_lanjut',
    media_ph: 'optimal',
    media_moisture: 'optimal'
  }
];

const insertStmt = db.prepare(`
  INSERT INTO recommendations (
    batch_code, variety, leaf_condition, growth_phase, media_ph, media_moisture,
    timing_status, timing_title, timing_note,
    top_fertilizer_code, top_fertilizer_name, top_score, is_equivalent,
    second_fertilizer_code, second_fertilizer_name, second_score,
    dosage_level, dosage_amount, application_method, agronomic_notes,
    calculation_json, engine_version, run_by, scenario_id, scenario_name
  ) VALUES (
    @batch_code, @variety, @leaf_condition, @growth_phase, @media_ph, @media_moisture,
    @timing_status, @timing_title, @timing_note,
    @top_fertilizer_code, @top_fertilizer_name, @top_score, @is_equivalent,
    @second_fertilizer_code, @second_fertilizer_name, @second_score,
    @dosage_level, @dosage_amount, @application_method, @agronomic_notes,
    @calculation_json, @engine_version, @run_by, @scenario_id, @scenario_name
  )
`);

const insertedIds = [];

for (const sc of demoScenarios) {
  const timing = DosageService.checkTimingSuitability(sc.media_moisture);
  let sawResult = null;
  let topRank = null;
  let secondRank = null;
  let dosage = {
    level: 'Tidak diaplikasikan',
    amount: '-',
    method: timing.actionGuidance,
    agronomicNotes: timing.description
  };
  let dosageSecond = null;

  if (timing.allowRanking) {
    sawResult = SawService.calculate(
      {
        leafCondition: sc.leaf_condition,
        growthPhase: sc.growth_phase,
        mediaPh: sc.media_ph,
        mediaMoisture: sc.media_moisture
      },
      defaultScenario ? { weightsOverride: defaultScenario.weights } : {}
    );

    topRank = sawResult.ranking[0];
    secondRank = sawResult.ranking[1] || null;

    dosage = DosageService.determineDosage({
      fertilizerCode: topRank.fertilizerCode,
      fertilizerName: topRank.fertilizerName,
      growthPhase: sc.growth_phase,
      mediaPh: sc.media_ph,
      leafCondition: sc.leaf_condition
    });

    if (sawResult.isEquivalent && secondRank) {
      dosageSecond = DosageService.determineDosage({
        fertilizerCode: secondRank.fertilizerCode,
        fertilizerName: secondRank.fertilizerName,
        growthPhase: sc.growth_phase,
        mediaPh: sc.media_ph,
        leafCondition: sc.leaf_condition
      });
    }
  }

  const calculatedAt = new Date().toISOString();
  const calcPayload = {
    input: { ...sc },
    metadata: {
      engine_version: VERSI_MESIN,
      run_by: 'admin',
      scenario_id: defaultScenario ? defaultScenario.id : null,
      scenario_name: defaultScenario ? defaultScenario.name : 'Bobot Dasar',
      calculated_at: calculatedAt
    },
    engine_version: VERSI_MESIN,
    run_by: 'admin',
    scenario_id: defaultScenario ? defaultScenario.id : null,
    scenario_name: defaultScenario ? defaultScenario.name : 'Bobot Dasar',
    weights_used: sawResult ? sawResult.weights : (defaultScenario ? defaultScenario.weights : {}),
    values_x: sawResult ? sawResult.values : null,
    references: sawResult ? sawResult.references : null,
    normalized_r: sawResult ? sawResult.normalized : null,
    contributions_c: sawResult ? sawResult.contributions : null,
    scores_v: sawResult ? sawResult.scores : null,
    ranking: sawResult ? sawResult.ranking : null,
    warnings: sawResult ? sawResult.warnings : [],
    timing,
    saw: sawResult,
    dosage,
    dosageSecond,
    calculatedAt
  };

  const res = insertStmt.run({
    batch_code: sc.batch_code,
    variety: sc.variety,
    leaf_condition: sc.leaf_condition,
    growth_phase: sc.growth_phase,
    media_ph: sc.media_ph,
    media_moisture: sc.media_moisture,
    timing_status: timing.status,
    timing_title: timing.title,
    timing_note: timing.summary + ' ' + timing.actionGuidance,
    top_fertilizer_code: topRank ? topRank.fertilizerCode : null,
    top_fertilizer_name: topRank ? topRank.fertilizerName : 'Tidak ditentukan (Pemupukan Ditunda)',
    top_score: topRank ? topRank.score : null,
    is_equivalent: sawResult && sawResult.isEquivalent ? 1 : 0,
    second_fertilizer_code: secondRank ? secondRank.fertilizerCode : null,
    second_fertilizer_name: secondRank ? secondRank.fertilizerName : null,
    second_score: secondRank ? secondRank.score : null,
    dosage_level: dosage.level,
    dosage_amount: dosage.amount,
    application_method: dosage.method,
    agronomic_notes: dosage.agronomicNotes,
    calculation_json: JSON.stringify(calcPayload),
    engine_version: VERSI_MESIN,
    run_by: 'admin',
    scenario_id: defaultScenario ? defaultScenario.id : null,
    scenario_name: defaultScenario ? defaultScenario.name : 'Bobot Dasar'
  });

  AuditService.log({
    username: 'admin',
    role: 'admin',
    action: 'BUAT_RUN',
    targetType: 'recommendation',
    targetId: String(res.lastInsertRowid),
    status: 'BERHASIL',
    detail: `Run demo #${sc.batch_code} (${timing.status}) dengan skenario '${calcPayload.scenario_name}'.`
  });

  insertedIds.push(res.lastInsertRowid);
  console.log(`  ✓ Tersimpan: ID ${res.lastInsertRowid} (${sc.batch_code} - ${timing.status})`);
}

// 2. Start Express app on ephemeral localhost port
const app = require('../src/app');
const CDP_PORT = 9225;

const server = app.listen(0, '127.0.0.1', async () => {
  const PORT = server.address().port;
  console.log(`\nExpress app running on http://127.0.0.1:${PORT}`);

  // Simulasikan login admin untuk mendapatkan cookie session
  let adminCookie = '';
  await new Promise(resolve => {
    const req1 = http.request(`http://127.0.0.1:${PORT}/login`, res1 => {
      let body = '';
      const setCookie = res1.headers['set-cookie'] ? res1.headers['set-cookie'][0].split(';')[0] : '';
      res1.on('data', c => { body += c; });
      res1.on('end', () => {
        const csrfMatch = body.match(/name="_csrf"\s+value="([a-f0-9]+)"/);
        const csrfToken = csrfMatch ? csrfMatch[1] : '';

        const postData = new URLSearchParams({
          _csrf: csrfToken,
          username: 'admin',
          password: 'admin123'
        }).toString();

        const req2 = http.request(`http://127.0.0.1:${PORT}/login`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            'Content-Length': Buffer.byteLength(postData),
            Cookie: setCookie
          }
        }, res2 => {
          if (res2.headers['set-cookie']) {
            adminCookie = res2.headers['set-cookie'][0].split(';')[0];
          } else {
            adminCookie = setCookie;
          }
          console.log('✓ Admin login berhasil untuk capture halaman terproteksi');
          resolve();
        });
        req2.write(postData);
        req2.end();
      });
    });
    req1.end();
  });

  // 3. Start Headless Chrome dengan CDP
  console.log(`\nMemulai Headless Chrome dengan remote debugging port ${CDP_PORT}...`);
  const tmpUserDataDir = path.join(os.tmpdir(), 'chrome_screenshot_tmp_' + Date.now());
  const chrome = spawn('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', [
    '--headless=new',
    `--remote-debugging-port=${CDP_PORT}`,
    '--no-sandbox',
    '--disable-gpu',
    `--user-data-dir=${tmpUserDataDir}`,
    '--window-size=1400,900'
  ]);

  await new Promise(r => setTimeout(r, 2000));

  async function captureCDP(url, filename, options = {}) {
    console.log(`\nMenangkap screenshot: ${filename} dari ${url}...`);

    const targetInfo = await new Promise((resolve, reject) => {
      const req = http.request({
        hostname: '127.0.0.1',
        port: CDP_PORT,
        path: `/json/new?${encodeURIComponent(url)}`,
        method: 'PUT'
      }, res => {
        let data = '';
        res.on('data', c => { data += c; });
        res.on('end', () => resolve(JSON.parse(data)));
      });
      req.on('error', reject);
      req.end();
    });

    const ws = new WebSocket(targetInfo.webSocketDebuggerUrl);
    let msgId = 1;
    function sendCommand(method, params = {}) {
      return new Promise((resolve, reject) => {
        const id = msgId++;
        const payload = JSON.stringify({ id, method, params });
        function handler(event) {
          const res = JSON.parse(event.data);
          if (res.id === id) {
            ws.removeEventListener('message', handler);
            if (res.error) reject(res.error);
            else resolve(res.result);
          }
        }
        ws.addEventListener('message', handler);
        ws.send(payload);
      });
    }

    await new Promise(resolve => ws.addEventListener('open', resolve));
    await sendCommand('Network.enable');
    await sendCommand('Page.enable');

    if (options.cookie) {
      const pair = options.cookie.split('=');
      await sendCommand('Network.setCookie', {
        name: pair[0],
        value: pair.slice(1).join('='),
        domain: '127.0.0.1',
        path: '/'
      });
    }

    await sendCommand('Emulation.setDeviceMetricsOverride', {
      width: options.width || 1400,
      height: options.height || 900,
      deviceScaleFactor: 1.5,
      mobile: false
    });

    await sendCommand('Page.navigate', { url });
    await new Promise(r => setTimeout(r, options.delay || 1500));

    const shot = await sendCommand('Page.captureScreenshot', {
      format: 'png',
      captureBeyondViewport: options.fullPage || false
    });

    const buffer = Buffer.from(shot.data, 'base64');
    const projectPath = path.join(PROJECT_SS_DIR, filename);
    fs.writeFileSync(projectPath, buffer);
    console.log(`  ✓ Tersimpan di: ${projectPath} (${buffer.length} bytes)`);

    if (ARTIFACT_DIR) {
      const artifactPath = path.join(ARTIFACT_DIR, filename);
      fs.writeFileSync(artifactPath, buffer);
    }

    await sendCommand('Page.close');
    ws.close();

    await new Promise(resolve => {
      http.get(`http://127.0.0.1:${CDP_PORT}/json/close/${targetInfo.id}`, () => resolve());
    });
  }

  try {
    await captureCDP(`http://127.0.0.1:${PORT}/`, '01_dashboard.png', { delay: 2000, width: 1400, height: 950 });
    await captureCDP(`http://127.0.0.1:${PORT}/rekomendasi/baru`, '00_form_input.png', { delay: 1500, width: 1400, height: 1100 });
    await captureCDP(`http://127.0.0.1:${PORT}/riwayat`, '02_halaman_riwayat.png', { delay: 1500, width: 1400, height: 900, cookie: adminCookie });
    await captureCDP(`http://127.0.0.1:${PORT}/pengaturan`, '03_halaman_pengaturan.png', { delay: 1500, width: 1400, height: 1000, cookie: adminCookie });
    await captureCDP(`http://127.0.0.1:${PORT}/rekomendasi/hasil/${insertedIds[0]}?alt=A1`, '04_hasil_pilihan_setara_saw.png', { delay: 1500, width: 1400, height: 1200, fullPage: true });
    await captureCDP(`http://127.0.0.1:${PORT}/rekomendasi/hasil/${insertedIds[1]}`, '05_hasil_tunda.png', { delay: 1500, width: 1400, height: 900 });
    await captureCDP(`http://127.0.0.1:${PORT}/rekomendasi/hasil/${insertedIds[2]}`, '06_hasil_siram_dahulu.png', { delay: 1500, width: 1400, height: 950 });
    await captureCDP(`http://127.0.0.1:${PORT}/rekomendasi/hasil/${insertedIds[3]}`, '07_hasil_ph_asam.png', { delay: 1500, width: 1400, height: 1050 });
    await captureCDP(`http://127.0.0.1:${PORT}/login`, '08_login.png', { delay: 1500, width: 1400, height: 850 });
    await captureCDP(`http://127.0.0.1:${PORT}/skenario`, '09_skenario.png', { delay: 1500, width: 1400, height: 1100, fullPage: true, cookie: adminCookie });
    await captureCDP(`http://127.0.0.1:${PORT}/audit`, '10_audit.png', { delay: 1500, width: 1400, height: 950, cookie: adminCookie });

    console.log('\n============================================================');
    console.log('🎉 SELURUH 11 SCREENSHOT BERHASIL DITANGKAP DAN DISIMPAN!');
    console.log('============================================================\n');
  } catch (err) {
    console.error('❌ Gagal saat menangkap screenshot:', err);
    process.exitCode = 1;
  } finally {
    chrome.kill();
    try {
      fs.rmSync(tmpUserDataDir, { recursive: true, force: true });
    } catch (e) {}
    if (typeof server.closeAllConnections === 'function') {
      server.closeAllConnections();
    }
    server.close(() => {
      console.log('Server ditutup.');
      process.exit();
    });
  }
});
