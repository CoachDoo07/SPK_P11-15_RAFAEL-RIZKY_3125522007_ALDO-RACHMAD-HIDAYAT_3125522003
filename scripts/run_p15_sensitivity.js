process.env.DB_PATH = ':memory:';
process.env.NODE_ENV = 'test';

const db = require('../src/config/database');
const { seedDatabase } = require('../src/config/seed');
seedDatabase(true);

const ScenarioService = require('../src/services/scenarioService');
const SawService = require('../src/services/sawService');

const DEMO_CASES = [
  {
    id: 'D1',
    name: 'Pre-Nursery Daun Normal',
    input: { leafCondition: 'normal', growthPhase: 'pre_nursery', mediaPh: 'optimal', mediaMoisture: 'optimal' }
  },
  {
    id: 'D2',
    name: 'Defisiensi Nitrogen (N)',
    input: { leafCondition: 'menguning_merata', growthPhase: 'main_nursery_awal', mediaPh: 'optimal', mediaMoisture: 'optimal' }
  },
  {
    id: 'D3',
    name: 'Defisiensi Fosfat (P) Tanah Masam',
    input: { leafCondition: 'pucat_kerdil', growthPhase: 'main_nursery_awal', mediaPh: 'asam', mediaMoisture: 'optimal' }
  },
  {
    id: 'D4',
    name: 'Defisiensi Kalium (K)',
    input: { leafCondition: 'menguning_tepi', growthPhase: 'main_nursery_lanjut', mediaPh: 'optimal', mediaMoisture: 'optimal' }
  },
  {
    id: 'D5',
    name: 'Media Terlalu Basah (Aturan TUNDA)',
    input: { leafCondition: 'normal', growthPhase: 'main_nursery_awal', mediaPh: 'optimal', mediaMoisture: 'terlalu_basah' }
  },
  {
    id: 'D6',
    name: 'Media Kering (Aturan SIRAM DAHULU)',
    input: { leafCondition: 'menguning_merata', growthPhase: 'main_nursery_awal', mediaPh: 'optimal', mediaMoisture: 'rendah' }
  }
];

function collectSensitivityResults() {
  const criteria = SawService.getCriteria();
  const fertilizers = SawService.getFertilizers();
  const scenarios = ScenarioService.listAll();
  const report = [];

  for (const demo of DEMO_CASES) {
    const cmp = ScenarioService.compareAll(demo.input);
    const { values } = SawService.getMatrixValuesForSelection(criteria, fertilizers, {
      C1: demo.input.leafCondition,
      C2: demo.input.growthPhase,
      C3: demo.input.mediaPh,
      C4: demo.input.mediaMoisture
    });

    if (cmp.blockedByTiming) {
      report.push({
        demo,
        blockedByTiming: true,
        timingStatus: cmp.timing.status,
        values,
        runs: scenarios.map(sc => ({
          scenarioCode: sc.code,
          scenarioName: sc.name,
          weights: sc.weights,
          winnerCode: null,
          winnerName: 'DITUNDA (SAW tidak dijalankan)',
          winnerScore: null,
          secondCode: null,
          secondScore: null,
          isEquivalent: false,
          hasTie: false,
          winnerChanged: false,
          ranking: []
        }))
      });
      continue;
    }

    report.push({
      demo,
      blockedByTiming: false,
      timingStatus: cmp.timing.status,
      values,
      runs: cmp.results.map(r => {
        const second = r.ranking[1] || null;
        return {
          scenarioCode: r.scenario.code,
          scenarioName: r.scenario.name,
          weights: r.scenario.weights,
          winnerCode: r.winner.fertilizerCode,
          winnerName: r.winner.fertilizerName,
          winnerScore: r.winner.score,
          secondCode: second ? second.fertilizerCode : null,
          secondName: second ? second.fertilizerName : null,
          secondScore: second ? second.score : null,
          isEquivalent: r.saw.isEquivalent,
          hasTie: r.saw.hasTie,
          winnerChanged: r.winnerChanged,
          ranking: r.ranking.map(item => ({
            code: item.fertilizerCode,
            name: item.fertilizerName,
            score: item.score,
            rank: item.rank,
            baseRank: item.baseRank,
            rankDelta: item.rankDelta
          }))
        };
      })
    });
  }

  return { scenarios, report };
}

if (require.main === module) {
  const { scenarios, report } = collectSensitivityResults();
  console.log('=== ANALISIS SENSITIVITAS PROYEK (6 SKENARIO DEMO x 5 SKENARIO BOBOT = 30 KOMBINASI) ===\n');
  console.log('Skenario Bobot Terdaftar:');
  scenarios.forEach(s => {
    const wStr = ['C1', 'C2', 'C3', 'C4'].map(c => `${c}=${(s.weights[c] * 100).toFixed(0)}%`).join(' | ');
    console.log(` - ${s.code} (${s.name}): ${wStr}`);
  });

  for (const item of report) {
    console.log(`\n------------------------------------------------------------------`);
    console.log(`[${item.demo.id}] ${item.demo.name} (Timing: ${item.timingStatus})`);
    if (item.blockedByTiming) {
      console.log('  Nilai matriks tidak dijalankan karena Timing Rule = TUNDA (5/5 skenario diblokir).');
      continue;
    }
    console.log('  Nilai x_ij:', JSON.stringify(item.values));
    for (const r of item.runs) {
      const rankLine = r.ranking.map(x => `${x.code}#${x.rank}(Δ${x.rankDelta >= 0 ? '+' : ''}${x.rankDelta}, ${x.score.toFixed(4)})`).join(' > ');
      console.log(
        `  * ${r.scenarioCode}: Juara=${r.winnerCode} (${r.winnerScore.toFixed(6)})`
        + `${r.winnerChanged ? ' [BERUBAH DARI DASAR]' : ''}`
        + `${r.isEquivalent ? ' [SETARA <0.05]' : ''}`
        + `${r.hasTie ? ' [TIE]' : ''}`
      );
      console.log(`    Urutan: ${rankLine}`);
    }
  }
}

module.exports = {
  DEMO_CASES,
  collectSensitivityResults
};
