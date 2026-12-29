<script lang="ts" module>
	import { commas, countText } from '#lib/core/counts.ts';
	import {
		NAIVE_EXPECTED,
		NAIVE_READING,
		meaning,
		percentileCell,
		type Results
	} from '#lib/core/grading.ts';
	import file from '#lib/data/results.json';

	// The committed measurement. Nothing is computed here except the texts around the counts.
	const { design, program, calibration }: Results = file;
	const rows = [
		{
			forecast: '50th percentile',
			...percentileCell(calibration.atOrUnderP50, calibration.of, 50)
		},
		{
			forecast: '80th percentile',
			...percentileCell(calibration.atOrUnderP80, calibration.of, 80)
		},
		{
			forecast: 'Naive date',
			count: countText(calibration.atOrUnderNaive, calibration.of),
			expected: NAIVE_EXPECTED,
			reading: NAIVE_READING
		}
	];
</script>

<svelte:head>
	<title>Calibration</title>
</svelte:head>

<h1>Calibration</h1>

<p>All names and data on this page are invented.</p>

<p>
	The forecast page says when the program is likely to finish and how sure it is. This page checks
	that kind of forecast on simulated programs whose real duration is known, and counts how often the
	real duration was at or under what was forecast.
</p>

<p data-testid="design">
	{commas(design.programs)} simulated programs of {design.workstreams * design.tasksPerWorkstream} tasks
	in {design.workstreams} workstreams, built by the same rules as the bundled program on a separate seeded
	sequence. Each was forecast from its plan alone, by the same method as the forecast page, with {commas(
		design.trials
	)} runs. The bundled program is not one of them.
	{#if design.trials < program.trials}
		The forecast page uses {commas(program.trials)} runs; fewer were used here to keep the check fast.
	{/if}
</p>

<p data-testid="truth">
	The actual durations include effects the estimates do not capture. All tasks of a workstream share
	one slip, from {design.slipPercent}% shorter to {design.slipPercent}% longer, so slips in a
	workstream move together. Every remaining task takes {design.optimismPercent}% longer on average
	than its estimates say. And 1 remaining task in {design.unplannedOneIn} hides unplanned work of 1 to
	{design.unplannedMaxDays} working days. The forecast assumes none of this: it draws every task on its
	own from its three estimates.
</p>

<!-- A scrolling region must take focus, or a keyboard user cannot scroll a wide table. -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div class="scroll" role="region" aria-labelledby="counts-caption" tabindex="0">
	<table>
		<caption id="counts-caption">How often the actual duration was at or under the forecast</caption>
		<thead>
			<tr>
				<th scope="col">Forecast</th>
				<th scope="col">Programs at or under it</th>
				<th scope="col">Expected of a correct forecast</th>
				<th scope="col">Reading</th>
			</tr>
		</thead>
		<tbody>
			{#each rows as row (row.forecast)}
				<tr>
					<th scope="row">{row.forecast}</th>
					<td>{row.count}</td>
					<td>{row.expected}</td>
					<td>{row.reading}</td>
				</tr>
			{/each}
		</tbody>
	</table>
</div>

<p data-testid="meaning">{meaning(calibration).join(' ')}</p>

<p data-testid="reading">
	How to read the numbers. A program counts when its actual duration, the longest path through its
	plan as it really went, is at or under the forecast value. A correct 50th percentile is met in at
	least half of the programs and a correct 80th percentile in at least 8 in 10; durations are whole
	days, so a correct forecast can land a little above. The range beside each count is two standard
	errors either side of that share for the number of programs run.
</p>

<p data-testid="source">
	These numbers are read from a results file committed with the code. A test reruns the forecast and
	the whole simulation and fails when the file differs. This page does not rerun it. The method and
	the simulation were fixed before the first run, and nothing was changed after it.
</p>
