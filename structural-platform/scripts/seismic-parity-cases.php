<?php

/* Records results of the Laravel seismic services for tests/seismic-parity.test.js.
   Run after changing those services: php scripts/seismic-parity-cases.php > tests/fixtures/seismic-parity.json */
$laravel = dirname(__DIR__).'/backend/laravel';
foreach (glob("$laravel/app/Services/Seismic/*.php") as $file) {
    require $file;
}
require "$laravel/tests/Fixtures/Seismic/SapFixture.php";

use App\Services\Seismic\Sap2000SeismicImportService;
use App\Services\Seismic\SeismicCalculationService;
use Tests\Fixtures\Seismic\SapFixture;

$service = new Sap2000SeismicImportService;
$tables = SapFixture::tables();
$book = $service->apiSheets($tables);
$preview = $service->preview($book);
$mappings = SapFixture::mapping($preview);
$dto = $service->normalize($book, $mappings);

$axis = ['system' => 'B2', 'moment_eligible' => false];
$make = fn (array $project = [], array $x = [], array $y = [], array $rest = []) => array_merge(['project' => array_merge(SapFixture::project(), $project), 'directions' => ['X' => array_merge($axis, $x), 'Y' => array_merge($axis, $y)]], $rest);
$layers = fn (array $rows) => array_map(fn ($r) => ['top' => $r[0], 'bottom' => $r[1], 'value' => $r[2]], $rows);
$soil = fn (string $method, array $rows, array $more = []) => $make(array_merge(['site_method' => $method, 'profile_screened' => true, 'layers' => $layers($rows)], $more));
$reactions = ['source' => 'MS1', 'scope_confirmed' => true, 'basis' => 'pattern_reactions', 'reaction_scope_confirmed' => true, 'pattern_rows' => ['DEAD' => 'Base Reactions:2', 'LIVE' => 'Base Reactions:3']];
$model = ['source' => 'MS1', 'scope_confirmed' => true, 'basis' => 'model_mass', 'mass_row_id' => 'Mass Summary by Group:2', 'net_model_mass_confirmed' => true];
$rs = fn (string $case, string $row, array $more = []) => array_merge(['case' => $case, 'row_id' => $row, 'case_type' => 'response_spectrum', 'global_axes' => true, 'modal_combination_confirmed' => true, 'applicability_confirmed' => true, 'result_state' => 'raw', 'scale_source' => 'Synthetic'], $more);
$rsX = $rs('RSX', 'Base Reactions:4');
$rsY = $rs('RSY', 'Base Reactions:5');

$inputs = [
    'default' => $make(),
    'US units, moment frames' => $make(['units' => 'US', 'height' => 60, 'site_class' => 'D'], ['system' => 'C1', 'moment_eligible' => true, 'Tmodal' => 3.1], ['system' => 'C5', 'moment_eligible' => true, 'Tmodal' => .2]),
    'moment frame not eligible' => $make(['site_class' => 'C'], ['system' => 'C4'], ['system' => 'B1']),
    'long period above TL' => $make(['TL' => 1.5, 'S1' => .3, 'Ss' => .9, 'height' => 40, 'site_class' => 'D'], ['system' => 'C1', 'moment_eligible' => true, 'Tmodal' => 9], ['system' => 'C1', 'moment_eligible' => true]),
    'near fault, risk IV' => $make(['Ss' => 2, 'S1' => .8, 'risk' => 'IV', 'site_class' => 'B']),
    'near fault, risk III' => $make(['Ss' => 1.8, 'S1' => .75, 'risk' => 'III', 'site_class' => 'B']),
    'low hazard' => $make(['Ss' => .05, 'S1' => .02, 'site_class' => 'A']),
    'risk IV, moderate' => $make(['Ss' => .3, 'S1' => .09, 'risk' => 'IV', 'site_class' => 'C']),
    'height over limit' => $make(['Ss' => 1.1, 'S1' => .45, 'height' => 60, 'site_class' => 'D']),
    'prohibited system' => $make(['Ss' => 1.1, 'S1' => .45, 'site_class' => 'D'], ['system' => 'C4']),
    'site F' => $make(['site_f' => true]),
    'site specific' => $make(['site_specific' => true]),
    'soft clay' => $make(['site_class' => 'C', 'soft_clay_e' => true]),
    'N profile' => $soil('N', [[0, 5, 8], [5, 18, 22], [18, 30, 140]]),
    'Vs profile' => $soil('Vs', [[0, 10, 180], [10, 30, 420]]),
    'Vs rock' => $soil('Vs', [[0, 30, 900]], ['rock_confirmed' => true]),
    'Vs rock not confirmed' => $soil('Vs', [[0, 30, 1600]]),
    'profile with gap' => $soil('N', [[0, 5, 8], [6, 30, 22]]),
    'profile not 30 m' => $soil('N', [[0, 20, 8]]),
    'overrides' => $make(['Fa_override' => 2.08, 'Fv_override' => 3.3, 'coefficient_source' => 'Report', 'coefficient_reason' => 'Rounded', 'Ie_override' => 1.1, 'Ie_reason' => 'Owner']),
    'override without source' => $make(['Fa_override' => 2.08]),
    'override without reason' => $make(['Fa_override' => 2.08, 'coefficient_source' => 'Report']),
    'missing hazard source' => $make(['hazard_source' => null]),
    'missing Ss' => $make(['Ss' => null]),
    'zero S1' => $make(['S1' => 0]),
    'TL below Ts' => $make(['TL' => .1]),
    'unknown system' => $make([], ['system' => 'Z9']),
    'weight from reactions' => $make([], [], [], ['mass' => $reactions]),
    'weight from model mass' => $make([], [], [], ['mass' => $model]),
    'mass scope open' => $make([], [], [], ['mass' => ['source' => 'MS1']]),
    'mass not net' => $make([], [], [], ['mass' => array_merge($model, ['net_model_mass_confirmed' => false])]),
    'reaction reused' => $make([], [], [], ['mass' => array_merge($reactions, ['pattern_rows' => ['DEAD' => 'Base Reactions:2', 'LIVE' => 'Base Reactions:2']])]),
    'reaction from combination' => $make([], [], [], ['mass' => array_merge($reactions, ['pattern_rows' => ['DEAD' => 'Base Reactions:6', 'LIVE' => 'Base Reactions:3']])]),
    'spectrum check' => $make([], [], [], ['mass' => $reactions, 'rs' => ['X' => $rsX, 'Y' => $rsY]]),
    'spectrum check, scaled' => $make(['Ss' => .1, 'S1' => .05], [], [], ['mass' => $reactions, 'rs' => ['X' => array_merge($rsX, ['result_state' => 'scaled', 'applied_multiplier' => 1.4]), 'Y' => $rsY]]),
    'spectrum check without weight' => $make([], [], [], ['rs' => ['X' => $rsX, 'Y' => $rsY]]),
    'spectrum check on a combination' => $make([], [], [], ['mass' => $reactions, 'rs' => ['X' => $rs('ULS', 'Base Reactions:6')]]),
    'spectrum check not confirmed' => $make([], [], [], ['mass' => $reactions, 'rs' => ['X' => array_merge($rsX, ['global_axes' => false])]]),
];
$cases = [];
foreach ($inputs as $name => $input) {
    try {
        $result = (new SeismicCalculationService)->calculate($input, $dto);
        unset($result['calculated_at'], $result['input']);
        if (isset($result['spectrum']['curve'])) {
            $curve = $result['spectrum']['curve'];
            $result['spectrum']['curve'] = ['points' => count($curve), 'every_16th' => array_values(array_filter($curve, fn ($i) => $i % 16 === 0, ARRAY_FILTER_USE_KEY))];
        }
        $cases[] = ['name' => $name, 'input' => $input, 'result' => $result];
    } catch (InvalidArgumentException $e) {
        $cases[] = ['name' => $name, 'input' => $input, 'error' => $e->getMessage()];
    }
}
$json = json_encode(['tables' => $tables, 'mappings' => $mappings, 'preview' => $preview, 'dto' => $dto, 'cases' => $cases], JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
// The import time differs in every run.
echo preg_replace('/"imported_at":"[^"]*"/', '"imported_at":"-"', $json), "\n";
