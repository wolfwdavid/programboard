<script lang="ts" module>
	import { commas, countText, differenceText, ranked } from '#lib/core/counts.ts';
	import { programForecast } from '#lib/core/forecast.ts';
	import { PROGRAM } from '#lib/data/program.ts';

	const { trials, p50, p80, naive, criticality } = programForecast(PROGRAM.tasks);
	const runs = commas(trials);
	const byId = new Map(PROGRAM.tasks.map((task) => [task.id, task]));
	const workstreams = new Map(PROGRAM.workstreams.map(({ id, name }) => [id, name]));
	const most = ranked(criticality).map(({ id, count }) => {
		const task = byId.get(id);
		return {
			id,
			name: task?.name ?? '',
			workstream: workstreams.get(task?.workstream ?? '') ?? '',
			runs: countText(count, trials)
		};
	});
	const total = PROGRAM.tasks.length;
</script>

<svelte:head>
	<title>Forecast</title>
</svelte:head>

<h1>Forecast</h1>

<p>All names and data on this page are invented.</p>

<p data-testid="forecast-p50">
	Half of the {runs} runs finish within {p50} working days from the start: {differenceText(
		p50,
		naive
	)}.
</p>

<p data-testid="forecast-p80">
	8 in 10 of the {runs} runs finish within {p80} working days from the start: {differenceText(
		p80,
		naive
	)}.
</p>

<p data-testid="forecast-naive">
	The naive date is {naive} working days from the start: the longest path through the plan when every
	task takes exactly its likely estimate.
</p>

<p data-testid="forecast-method">
	Each run draws a duration in whole working days for every task that is not done, between its
	optimistic and its pessimistic estimate and most often its likely one, then takes the longest path
	through the plan. A task that is done counts at its likely estimate, because the plan records no
	other duration for it. A task in progress is drawn in full. Tasks are drawn independently of each
	other. The runs come from a seeded sequence, so these numbers are the same on every machine.
</p>

<!-- A scrolling region must take focus, or a keyboard user cannot scroll a wide table. -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div class="scroll" role="region" aria-labelledby="criticality-caption" tabindex="0">
	<table>
		<caption id="criticality-caption">Tasks most often on the critical path</caption>
		<thead>
			<tr>
				<th scope="col">Task</th>
				<th scope="col">Name</th>
				<th scope="col">Workstream</th>
				<th scope="col">Runs on the critical path</th>
			</tr>
		</thead>
		<tbody>
			{#each most as row (row.id)}
				<tr>
					<th scope="row">{row.id}</th>
					<td>{row.name}</td>
					<td>{row.workstream}</td>
					<td>{row.runs}</td>
				</tr>
			{/each}
		</tbody>
	</table>
</div>

<p data-testid="forecast-never">
	{total - most.length} of {total} tasks were on the critical path in no run.
</p>
